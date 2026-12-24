"use strict";

const API_BASE_URL = "http://localhost:5085";

// Same transitions as OrderWrites.cs.
const statusTransitions = {
    Pending: ["Confirmed", "Cancelled"],
    Confirmed: ["Shipping", "Cancelled"],
    Shipping: ["Completed"],
    Completed: [],
    Cancelled: []
};

async function request(path, options = {}) {
    let response;
    try {
        response = await fetch(API_BASE_URL + path, {
            ...options,
            cache: "no-store",
            headers: {
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...options.headers
            }
        });
    } catch {
        throw new Error("Cannot connect to the API. Check port 5085, Development mode and Live Server port 5500.");
    }

    if (!response.ok) {
        let message = "Request failed (HTTP " + response.status + ").";
        try {
            const body = await response.json();
            message = body.message || body.title || message;
        } catch {}
        throw new Error(message);
    }

    return response.status === 204 ? null : response.json();
}

const orderApi = {
    async getProducts() {
        const products = await request("/api/products");
        if (!Array.isArray(products)) throw new Error("Unexpected product response.");
        return products;
    },

    async getOrders(filters = {}, page = 1, pageSize = 20) {
        const params = new URLSearchParams();
        // Only send filters supported by the current GET endpoint.
        for (const key of ["customerId", "fromDate", "toDateExclusive"]) {
            if (filters[key]) params.set(key, filters[key]);
        }
        const query = params.toString();
        const data = await request("/api/orders" + (query ? "?" + query : ""));

        if (!Array.isArray(data)) throw new Error("Unexpected order response.");

        // Backend currently returns at most 50 rows. Paginate only these rows.
        // Status filtering is local and does not search all historical orders.
        const result = filters.status
            ? data.filter(order => order.status === filters.status)
            : data;
        return {
            items: result.slice((page - 1) * pageSize, page * pageSize),
            totalCount: result.length,
            fetchedCount: data.length,
            potentiallyLimited: data.length >= 50,
            page,
            pageSize
        };
    },

    async createOrder(data) {
        // The backend calculates the total from current PostgreSQL prices.
        const payload = {
            customerId: Number(data.customerId),
            items: data.items.map(item => ({
                productId: Number(item.productId),
                quantity: Number(item.quantity)
            }))
        };
        return request("/api/orders", {
            method: "POST",
            body: JSON.stringify(payload)
        });
    },

    async updateOrderStatus(orderId, status) {
        return request("/api/orders/" + orderId + "/status", {
            method: "PATCH",
            body: JSON.stringify({ status })
        });
    }
};
