// Change to false ONLY after the final API contract and CORS are confirmed.
const USE_MOCK_DATA = true;
const API_BASE_URL = "http://localhost:5085";

// Proposed workflow; confirm transitions and inventory rules with Backend.
const statusTransitions = {
    Pending: ["Confirmed", "Cancelled"],
    Confirmed: ["Shipping", "Cancelled"],
    Shipping: ["Completed"],
    Completed: [],
    Cancelled: []
};

async function request(path, options = {}) {
    const response = await fetch(API_BASE_URL + path, {
        ...options,
        headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers }
    });
    if (!response.ok) {
        let message = "Request failed (HTTP " + response.status + ").";
        try { const body = await response.json(); message = body.message || body.title || message; } catch {}
        throw new Error(message);
    }
    if (response.status === 204) return null;
    const text = await response.text();
    return text ? JSON.parse(text) : null;
}

function copy(value) {
    return JSON.parse(JSON.stringify(value));
}

const orderApi = {
    async getProducts() {
        if (USE_MOCK_DATA) return copy(mockProducts);
        // Proposed endpoint: expected JSON array.
        return request("/api/products");
    },

    async getCustomers() {
        if (USE_MOCK_DATA) return copy(mockCustomers);
        // Proposed endpoint: expected JSON array.
        return request("/api/customers");
    },

    async getOrders(filters = {}, page = 1, pageSize = 20) {
        if (USE_MOCK_DATA) {
            const result = mockOrders.filter(order =>
                (!filters.customerId || order.customerId === Number(filters.customerId)) &&
                (!filters.fromDate || order.createdAt.slice(0, 10) >= filters.fromDate) &&
                (!filters.toDateExclusive || order.createdAt.slice(0, 10) < filters.toDateExclusive) &&
                (!filters.status || order.status === filters.status)
            ).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.orderId - a.orderId);
            return {
                items: copy(result.slice((page - 1) * pageSize, page * pageSize)),
                totalCount: result.length, page, pageSize
            };
        }
        const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
        for (const [key, value] of Object.entries(filters)) {
            if (value) params.set(key, value);
        }
        const data = await request("/api/orders?" + params);
        // Existing GET API returns an array limited to 50, not full pagination.
        // Do not pretend that its length is the total number in PostgreSQL.
        if (Array.isArray(data)) {
            if (filters.status) throw new Error("Status filtering requires the updated API.");
            return { items: data.slice(0, pageSize), totalCount: null, page: 1, pageSize, limited: true };
        }
        // Proposed paginated API contract.
        if (!data || !Array.isArray(data.items) || !Number.isInteger(data.totalCount)) {
            throw new Error("Unexpected order response. Check the API contract.");
        }
        return data;
    },

    async getOrder(orderId) {
        if (!USE_MOCK_DATA) return request("/api/orders/" + orderId);
        const order = mockOrders.find(o => o.orderId === Number(orderId));
        if (!order) throw new Error("Order not found.");
        return copy(order);
    },

    async createOrder(data) {
        if (!USE_MOCK_DATA) {
            return request("/api/orders", { method: "POST", body: JSON.stringify(data) });
        }
        const customer = mockCustomers.find(c => c.customerId === Number(data.customerId));
        if (!customer) throw new Error("Select a valid customer.");
        if (!Array.isArray(data.items) || !data.items.length) throw new Error("Add at least one product.");
        const seen = new Set();
        const items = data.items.map(item => {
            const product = mockProducts.find(p => p.productId === Number(item.productId));
            const quantity = Number(item.quantity);
            if (!product || seen.has(product.productId) || !Number.isInteger(quantity) ||
                quantity < 1 || quantity > product.stockQty) {
                throw new Error("Invalid product or insufficient stock.");
            }
            seen.add(product.productId);
            return { productId: product.productId, productName: product.productName,
                quantity, unitPrice: product.unitPrice, lineTotal: product.unitPrice * quantity };
        });
        const now = new Date();
        const createdAt = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
        const order = {
            orderId: Math.max(0, ...mockOrders.map(o => o.orderId)) + 1,
            customerId: customer.customerId, customerName: customer.fullName,
            createdAt, status: "Pending", items,
            shippingAddress: data.shippingAddress || "", note: data.note || "",
            totalAmount: items.reduce((sum, item) => sum + item.lineTotal, 0)
        };
        for (const item of items) mockProducts.find(p => p.productId === item.productId).stockQty -= item.quantity;
        // Only new mock orders reserve stock; seeded historical orders do not.
        order.reservedStock = true;
        mockOrders.push(order);
        return copy(order);
    },

    async updateOrderStatus(orderId, status) {
        if (!USE_MOCK_DATA) {
            return request("/api/orders/" + orderId + "/status", {
                method: "PATCH", body: JSON.stringify({ status })
            });
        }
        const order = mockOrders.find(o => o.orderId === Number(orderId));
        if (!order || !(statusTransitions[order.status] || []).includes(status)) {
            throw new Error("Invalid status transition.");
        }
        if (status === "Cancelled" && order.reservedStock) {
            for (const item of order.items) mockProducts.find(p => p.productId === item.productId).stockQty += item.quantity;
            order.reservedStock = false;
        }
        order.status = status;
        return copy(order);
    }
};
