using Npgsql;
using NpgsqlTypes;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("OrdersDb")
    ?? throw new InvalidOperationException("Missing OrdersDb connection string.");

builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connectionString));

builder.Services.AddCors(options => options.AddPolicy("LocalFrontend", policy => policy
    .WithOrigins("http://localhost:5500", "http://127.0.0.1:5500")
    .WithMethods("GET", "POST", "PATCH")
    .WithHeaders("Content-Type")));

var app = builder.Build();
if (app.Environment.IsDevelopment())
    app.UseCors("LocalFrontend");
app.MapOrderWrites();

app.MapGet("/", () => "Order Index API is running.");

app.MapGet("/api/products", async (
    NpgsqlDataSource dataSource,
    CancellationToken cancellationToken) =>
{
    await using var command = dataSource.CreateCommand("""
        SELECT product_id, product_name, category, unit_price, stock_qty
        FROM public.products
        ORDER BY product_id;
        """);
    await using var reader = await command.ExecuteReaderAsync(cancellationToken);
    var products = new List<ProductListItem>();

    while (await reader.ReadAsync(cancellationToken))
    {
        products.Add(new ProductListItem(
            reader.GetInt32(0),
            reader.GetString(1),
            reader.GetString(2),
            reader.GetDecimal(3),
            reader.GetInt32(4)));
    }

    return Results.Ok(products);
});

app.MapGet("/api/orders", async Task<IResult> (
    int? customerId,
    DateOnly? fromDate,
    DateOnly? toDateExclusive,
    int? page,
    NpgsqlDataSource dataSource,
    CancellationToken cancellationToken) =>
{
    if (customerId is <= 0)
        return Results.BadRequest(new { message = "customerId must be positive." });

    if (page is <= 0)
        return Results.BadRequest(new { message = "page must be a positive integer." });

    if (fromDate == DateOnly.MinValue || toDateExclusive == DateOnly.MinValue)
        return Results.BadRequest(new { message = "The date is outside the supported range." });

    if (fromDate.HasValue && toDateExclusive.HasValue
        && fromDate.Value >= toDateExclusive.Value)
    {
        return Results.BadRequest(new
        {
            message = "toDateExclusive must be later than fromDate."
        });
    }

    const int pageSize = 20;
    var offset = ((long)(page ?? 1) - 1) * pageSize;
    var filters = new List<string>();

    await using var command = dataSource.CreateCommand();
    command.Parameters.Add("pageSize", NpgsqlDbType.Integer).Value = pageSize;
    command.Parameters.Add("offset", NpgsqlDbType.Bigint).Value = offset;

    if (customerId.HasValue)
    {
        filters.Add("customer_id = @customerId");
        command.Parameters.Add("customerId", NpgsqlDbType.Integer)
            .Value = customerId.Value;
    }

    if (fromDate.HasValue)
    {
        filters.Add("created_at >= @fromDate");
        command.Parameters.Add("fromDate", NpgsqlDbType.TimestampTz)
            .Value = VietnamMidnightUtc(fromDate.Value);
    }

    if (toDateExclusive.HasValue)
    {
        filters.Add("created_at < @toDateExclusive");
        command.Parameters.Add("toDateExclusive", NpgsqlDbType.TimestampTz)
            .Value = VietnamMidnightUtc(toDateExclusive.Value);
    }

    var whereClause = filters.Count == 0
        ? ""
        : $"WHERE {string.Join(" AND ", filters)}";

    command.CommandText = $"""
        SELECT order_id, customer_id, created_at, order_status, total_amount
        FROM public.orders
        {whereClause}
        ORDER BY created_at DESC, order_id DESC
        LIMIT @pageSize OFFSET @offset;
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

static DateTime VietnamMidnightUtc(DateOnly date) =>
    new DateTimeOffset(date.ToDateTime(TimeOnly.MinValue), TimeSpan.FromHours(7)).UtcDateTime;

record ProductListItem(
    int ProductId,
    string ProductName,
    string Category,
    decimal UnitPrice,
    int StockQty);

record OrderListItem(
    int OrderId,
    int CustomerId,
    DateTime CreatedAt,
    string Status,
    decimal TotalAmount);
