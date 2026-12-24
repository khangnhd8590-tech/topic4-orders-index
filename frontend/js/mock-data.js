// Development data follows the PostgreSQL schema (camelCase JSON).
// Small sample only: the real 100,000 records belong to PostgreSQL.
const mockCustomers = Array.from({ length: 12 }, (_, i) => ({
    customerId: i === 11 ? 101 : i + 1,
    fullName: "Customer " + (i === 11 ? 101 : i + 1),
    city: "Ho Chi Minh City"
}));

const categories = ["Laptop", "Smartphone", "Keyboard", "Headset", "Monitor"];
const mockProducts = Array.from({ length: 20 }, (_, i) => ({
    productId: i + 1,
    productName: categories[i % 5] + " Model " + (i + 1),
    category: categories[i % 5],
    unitPrice: 100000 + (((i + 1) * 73) % 200) * 50000,
    stockQty: 50 + (((i + 1) * 19) % 500)
}));

const statuses = ["Pending", "Confirmed", "Shipping", "Completed", "Cancelled"];
const mockOrders = Array.from({ length: 65 }, (_, i) => {
    const customer = mockCustomers[i % mockCustomers.length];
    const items = [mockProducts[i % 20], mockProducts[(i + 3) % 20]].map((p, j) => ({
        productId: p.productId, productName: p.productName,
        quantity: j + 1, unitPrice: p.unitPrice, lineTotal: (j + 1) * p.unitPrice
    }));
    return {
        orderId: i + 1, customerId: customer.customerId, customerName: customer.fullName,
        createdAt: new Date(Date.UTC(2026, 11, 1 + i % 23, 9 + i % 8)).toISOString().slice(0, 19),
        status: statuses[i % statuses.length],
        totalAmount: items.reduce((sum, item) => sum + item.lineTotal, 0),
        shippingAddress: "Ho Chi Minh City", note: "", items
    };
});
