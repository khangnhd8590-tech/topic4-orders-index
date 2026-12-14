using System.Data;
using Microsoft.Data.SqlClient;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("OrdersDb")
    ?? throw new InvalidOperationException("Missing OrdersDb connection string.");

var app = builder.Build();

app.MapGet("/", () => "Order Index API is running.");

app.MapGet("/api/orders", async Task<IResult> (
    int? customerId,
    DateOnly? fromDate,
    DateOnly? toDateExclusive,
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

    await using var connection = new SqlConnection(connectionString);
    await using var command = connection.CreateCommand();

    if (customerId.HasValue)
    {
        filters.Add("CustomerID = @CustomerID");
        command.Parameters.Add("@CustomerID", SqlDbType.Int)
            .Value = customerId.Value;
    }

    if (fromDate.HasValue)
    {
        filters.Add("CreatedAt >= @FromDate");
        command.Parameters.Add("@FromDate", SqlDbType.DateTime2)
            .Value = fromDate.Value.ToDateTime(TimeOnly.MinValue);
    }

    if (toDateExclusive.HasValue)
    {
        filters.Add("CreatedAt < @ToDateExclusive");
        command.Parameters.Add("@ToDateExclusive", SqlDbType.DateTime2)
            .Value = toDateExclusive.Value.ToDateTime(TimeOnly.MinValue);
    }

    var whereClause = filters.Count == 0
        ? ""
        : $"WHERE {string.Join(" AND ", filters)}";

    command.CommandText = $"""
        SELECT TOP (50) OrderID, CustomerID, CreatedAt, Status, TotalAmount
        FROM dbo.Orders
        {whereClause}
        ORDER BY CreatedAt DESC, OrderID DESC;
        """;

    await connection.OpenAsync(cancellationToken);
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