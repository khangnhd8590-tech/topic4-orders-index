
// API Configuration
const USE_MOCK_DATA = true;
const API_BASE_URL = "http://localhost:5085";

// Order API Service
const orderApi = {
    async getOrders(filters = {}) {

        const {
            customerId,
            fromDate,
            toDateExclusive
        } = filters;

        // Mock Data Mode
        if (USE_MOCK_DATA) {
            let result = mockOrders.map(order => ({ ...order }));

            if (customerId) {
                result = result.filter(order =>
                    order.customerId === Number(customerId)
                );
            }

            if (fromDate) {
                result = result.filter(order =>
                    order.createdAt.slice(0, 10) >= fromDate
                );
            }

            if (toDateExclusive) {
                result = result.filter(order =>
                    order.createdAt.slice(0, 10) < toDateExclusive
                );
            }

            return result.sort((a, b) =>
                b.createdAt.localeCompare(a.createdAt)
                || b.orderId - a.orderId
            ).slice(0, 50);
        }

        // Real API Mode
        const params = new URLSearchParams();

        if (customerId) {
            params.set("customerId", customerId);
        }

        if (fromDate) {
            params.set("fromDate", fromDate);
        }

        if (toDateExclusive) {
            params.set("toDateExclusive", toDateExclusive);
        }

        const response = await fetch(
            `${API_BASE_URL}/api/orders?${params.toString()}`
        );

        if (!response.ok) {
            throw new Error("Failed to load orders.");
        }

       
        return await response.json();
    },

    // Create a new order
    async createOrder(orderData) {

        if (USE_MOCK_DATA) {
            const newId = Math.max(
                0,
                ...mockOrders.map(order => order.orderId)
            ) + 1;

            const now = new Date();

            const localDate = new Date(
                now.getTime() - now.getTimezoneOffset() * 60000
            ).toISOString().slice(0, 19);

            const newOrder = {
                orderId: newId,
                customerId: Number(orderData.customerId),
                createdAt: localDate,
                status: orderData.status,
                totalAmount: Number(orderData.totalAmount)
            };

            mockOrders.push(newOrder);

            return { ...newOrder };
        }

        const response = await fetch(
            `${API_BASE_URL}/api/orders`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(orderData)
            }
        );

        if (!response.ok) {
            throw new Error("Failed to create order.");
        }

       
        return response;
    },

    // Update order status
    async updateOrderStatus(orderId, status) {

        if (USE_MOCK_DATA) {

            const order = mockOrders.find(
                item => item.orderId === Number(orderId)
            );

            if (!order) {
                throw new Error("Order not found.");
            }

            if (order.status !== "Pending" ||
                status !== "Confirmed") {
                throw new Error("Invalid status transition.");
            }

            order.status = status;

            return { ...order };
        }

        const response = await fetch(
            `${API_BASE_URL}/api/orders/${orderId}/status`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ status })
            }
        );

        if (!response.ok) {
            throw new Error("Failed to update order status.");
        }

        return response;
    }
};
