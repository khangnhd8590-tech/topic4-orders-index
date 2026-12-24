using Npgsql;

internal static class OrderWrites
{
    internal record Line(int ProductId, int Quantity);
    internal record NewOrder(int CustomerId, Line?[]? Items);
    internal record StatusChange(string? Status);

    public static void MapOrderWrites(this WebApplication app)
    {
        app.MapPost("/api/orders", Create);
        app.MapPatch("/api/orders/{id:int}/status", ChangeStatus);
    }

    private static IResult Invalid(string message) => Results.BadRequest(new { message });

    private static async Task<IResult> Create(NewOrder request, NpgsqlDataSource db, CancellationToken ct)
    {
        if (request.CustomerId <= 0)
            return Invalid("customerId must be positive.");
        if (request.Items is not { Length: > 0 })
            return Invalid("At least one item is required.");

        var quantities = new Dictionary<int, int>();
        foreach (var item in request.Items)
        {
            if (item is null || item.ProductId <= 0 || item.Quantity <= 0)
                return Invalid("Each productId and quantity must be positive.");
            if (!quantities.TryAdd(item.ProductId, item.Quantity))
                return Invalid("Use one line per product and adjust its quantity.");
        }

        await using var connection = await db.OpenConnectionAsync(ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        try
        {
            // Use one price snapshot. Keep the selected rows stable until commit.
            await using var prices = new NpgsqlCommand("""
                SELECT product_id, unit_price, stock_qty FROM public.products
                WHERE product_id = ANY(@ids) ORDER BY product_id FOR SHARE
                """, connection, tx);
            var ids = quantities.Keys.ToArray();
            prices.Parameters.AddWithValue("ids", ids);
            decimal total = 0;
            var unitPrices = new Dictionary<int, decimal>();
            await using (var reader = await prices.ExecuteReaderAsync(ct))
            {
                while (await reader.ReadAsync(ct))
                {
                    var id = reader.GetInt32(0);
                    if (quantities[id] > reader.GetInt32(2))
                        return Invalid($"Quantity exceeds available stock for product {id}.");
                    var price = reader.GetDecimal(1);
                    unitPrices.Add(id, price);
                    total += price * quantities[id];
                }
            }
            if (unitPrices.Count != ids.Length)
                return Invalid("One or more products do not exist.");

            await using var header = new NpgsqlCommand("""
                INSERT INTO public.orders (customer_id, created_at, order_status, total_amount)
                SELECT customer_id, NOW(), 'Pending', @total
                FROM public.customers WHERE customer_id = @customer
                RETURNING order_id, customer_id, created_at, order_status, total_amount
                """, connection, tx);
            header.Parameters.AddWithValue("customer", request.CustomerId);
            header.Parameters.AddWithValue("total", total);
            OrderListItem order;
            await using (var reader = await header.ExecuteReaderAsync(ct))
            {
                if (!await reader.ReadAsync(ct))
                    return Invalid("Customer does not exist.");
                order = ReadOrder(reader);
            }

            await using var details = new NpgsqlCommand("""
                INSERT INTO public.order_items (order_id, product_id, quantity, unit_price)
                SELECT @orderId, product_id, quantity, price
                FROM unnest(@ids, @quantities, @prices) AS lines(product_id, quantity, price)
                """, connection, tx);
            details.Parameters.AddWithValue("orderId", order.OrderId);
            details.Parameters.AddWithValue("ids", ids);
            details.Parameters.AddWithValue("quantities", ids.Select(id => quantities[id]).ToArray());
            details.Parameters.AddWithValue("prices", ids.Select(id => unitPrices[id]).ToArray());
            if (await details.ExecuteNonQueryAsync(ct) != ids.Length)
                throw new InvalidOperationException("Incomplete order details.");

            await tx.CommitAsync(ct);
            return Results.Json(order, statusCode: StatusCodes.Status201Created);
        }
        // Disposing an uncommitted transaction rolls back the header and all lines.
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.NumericValueOutOfRange)
        {
            return Invalid("Order amount exceeds the database limit.");
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.ForeignKeyViolation)
        {
            return Invalid("Customer or product no longer exists.");
        }
    }

    private static bool Allowed(string current, string next) => current switch
    {
        "Pending" => next is "Confirmed" or "Cancelled",
        "Confirmed" => next is "Shipping" or "Cancelled",
        "Shipping" => next == "Completed",
        _ => false
    };

    private static async Task<IResult> ChangeStatus(int id, StatusChange request,
        NpgsqlDataSource db, CancellationToken ct)
    {
        if (id <= 0)
            return Invalid("Order ID must be positive.");
        if (request.Status is not ("Pending" or "Confirmed" or "Shipping" or "Completed" or "Cancelled"))
            return Invalid("Unknown order status.");

        await using var connection = await db.OpenConnectionAsync(ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        // Concurrent updates must check the state after the previous writer commits.
        await using var lookup = new NpgsqlCommand(
            "SELECT order_status FROM public.orders WHERE order_id = @id FOR UPDATE", connection, tx);
        lookup.Parameters.AddWithValue("id", id);
        if (await lookup.ExecuteScalarAsync(ct) is not string current)
            return Results.NotFound(new { message = "Order not found." });
        if (!Allowed(current, request.Status))
            return Results.Conflict(new { message = $"Cannot change {current} to {request.Status}." });

        await using var update = new NpgsqlCommand("""
            UPDATE public.orders SET order_status = @status WHERE order_id = @id
            RETURNING order_id, customer_id, created_at, order_status, total_amount
            """, connection, tx);
        update.Parameters.AddWithValue("id", id);
        update.Parameters.AddWithValue("status", request.Status);
        OrderListItem order;
        await using (var reader = await update.ExecuteReaderAsync(ct))
        {
            await reader.ReadAsync(ct);
            order = ReadOrder(reader);
        }
        await tx.CommitAsync(ct);
        return Results.Ok(order);
    }

    private static OrderListItem ReadOrder(NpgsqlDataReader reader) =>
        new(reader.GetInt32(0), reader.GetInt32(1), reader.GetDateTime(2),
            reader.GetString(3), reader.GetDecimal(4));
}
