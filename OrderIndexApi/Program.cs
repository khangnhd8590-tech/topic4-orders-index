using Npgsql;
using NpgsqlTypes;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("OrdersDb")
    ?? throw new InvalidOperationException("Missing OrdersDb connection string.");

builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connectionString));

var app = builder.Build();

app.MapGet("/", () => "Order Index API is running.");

app.MapGet("/api/orders", async Task<IResult> (
    int? customerId,
    DateOnly? fromDate,
    DateOnly? toDateExclusive,
    NpgsqlDataSource dataSource,
    CancellationToken cancellationToken) =>
{
    if (customerId is <= 0)
        return Results.BadRequest(new { message = "customerId must be positive." });

    if (fromDate.HasValue && toDateExclusive.HasValue
        && fromDate.Value >= toDateExclusive.Value)
    {
        return Results.BadRequest(new
        {
            message = "toDateExclusive must be later than fromDate."
        });
    }

    var filters = new List<string>();

    await using var command = dataSource.CreateCommand();

    if (customerId.HasValue)
    {
        filters.Add("customer_id = @customerId");
        command.Parameters.Add("customerId", NpgsqlDbType.Integer)
            .Value = customerId.Value;
    }

    if (fromDate.HasValue)
    {
        filters.Add("created_at >= @fromDate");
        command.Parameters.Add("fromDate", NpgsqlDbType.Timestamp)
            .Value = fromDate.Value.ToDateTime(TimeOnly.MinValue);
    }

    if (toDateExclusive.HasValue)
    {
        filters.Add("created_at < @toDateExclusive");
        command.Parameters.Add("toDateExclusive", NpgsqlDbType.Timestamp)
            .Value = toDateExclusive.Value.ToDateTime(TimeOnly.MinValue);
    }

    var whereClause = filters.Count == 0
        ? ""
        : $"WHERE {string.Join(" AND ", filters)}";

    command.CommandText = $"""
        SELECT order_id, customer_id, created_at, status, total_amount
        FROM public.orders
        {whereClause}
        ORDER BY created_at DESC, order_id DESC
        LIMIT 50;
        """;

    await using var reader = await command.ExecuteReaderAsync(cancellationToken);

    var orders = new List<OrderListItem>();
    while (await reader.ReadAsync(cancellationToken))
    {
        orders.Add(new OrderListItem(
            reader.GetInt32(0),
            reader.GetInt32(1),
            reader.GetDateTime(2),
            reader.GetString(3),
            reader.GetDecimal(4)));
    }

    return Results.Ok(orders);
});

app.Run();

record OrderListItem(
    int OrderId,
    int CustomerId,
    DateTime CreatedAt,
    string Status,
    decimal TotalAmount);
