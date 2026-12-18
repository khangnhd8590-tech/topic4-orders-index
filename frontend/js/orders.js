
// Store displayed orders
let orders = [];

// Format total amount
function formatCurrency(amount) {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(amount);
}

// Format order date
function formatDate(dateString) {
    return new Date(dateString).toLocaleString("en-GB");
}

// Render order list
function renderOrders(orderList) {
    const tableBody = document.getElementById("orderTableBody");

    tableBody.replaceChildren();

    if (orderList.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    No orders available.
                </td>
            </tr>
        `;
    } else {
        orderList.forEach(order => {
            const row = document.createElement("tr");

            const values = [
                order.orderId,
                order.customerId,
                formatDate(order.createdAt)
            ];

            values.forEach(value => {
                const cell = row.insertCell();
                cell.textContent = value;
            });

            // Status column
            const statusCell = row.insertCell();
            const statusBadge = document.createElement("span");

            const status = String(order.status);
            const statusClass = status.toLowerCase();

            statusBadge.className = "status";

            if (["pending", "confirmed", "completed", "cancelled"]
                .includes(statusClass)) {
                statusBadge.classList.add(`status-${statusClass}`);
            }

            statusBadge.textContent = status;
            statusCell.appendChild(statusBadge);

            // Amount column
            const amountCell = row.insertCell();
            amountCell.textContent =
                formatCurrency(order.totalAmount);

            // Action column
            const actionCell = row.insertCell();
            const updateButton = document.createElement("button");

            updateButton.className = "btn-update";
            updateButton.textContent = "Update Status";
            updateButton.dataset.id = order.orderId;

updateButton.disabled = order.status !== "Pending";

updateButton.addEventListener("click", () => {
    openStatusModal(order);
});

            actionCell.appendChild(updateButton);
            tableBody.appendChild(row);
        });
    }

    document.getElementById("resultCount").textContent =
        `${orderList.length} orders`;

    updateStatistics(orderList);
}

// Update dashboard statistics
function updateStatistics(orderList) {
    const total = orderList.length;

    const pending = orderList.filter(
        order => order.status === "Pending"
    ).length;

    const confirmed = orderList.filter(
        order => order.status === "Confirmed"
    ).length;

    const totalAmount = orderList.reduce(
        (sum, order) => sum + Number(order.totalAmount),
        0
    );

    document.getElementById("totalOrders").textContent =
        total;

    document.getElementById("pendingOrders").textContent =
        pending;

    document.getElementById("confirmedOrders").textContent =
        confirmed;

    document.getElementById("totalRevenue").textContent =
        formatCurrency(totalAmount);
}

// Load orders
async function loadOrders(filters = {}) {
    try {
        orders = await orderApi.getOrders(filters);
        renderOrders(orders);
    } catch (error) {
        console.error(error);

        document.getElementById("orderTableBody").innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    Failed to load orders.
                </td>
            </tr>
        `;
    }
}


// Convert inclusive end date to exclusive end date
function getNextDate(dateString) {
    const date = new Date(dateString + "T00:00:00Z");

    date.setUTCDate(date.getUTCDate() + 1);

    return date.toISOString().slice(0, 10);
}

// Handle search
async function handleSearch(event) {
    event.preventDefault();

    const customerId =
        document.getElementById("customerId").value;

    const fromDate =
        document.getElementById("fromDate").value;

    const toDate =
        document.getElementById("toDate").value;

    // Validate date range
    if (fromDate && toDate && fromDate > toDate) {
        alert("To Date must not be earlier than From Date.");
        return;
    }

    const filters = {
        customerId: customerId,
        fromDate: fromDate,
        toDateExclusive: toDate ? getNextDate(toDate) : ""
    };

    await loadOrders(filters);
}

// Handle reset
function handleReset() {
    loadOrders();
}


// Open create order modal
function openOrderModal() {
    document.getElementById("createOrderForm").reset();

    document.getElementById("orderModal").showModal();
}

// Close create order modal
function closeOrderModal() {
    document.getElementById("orderModal").close();
}

// Handle create order
async function handleCreateOrder(event) {
    event.preventDefault();

    const customerId = Number(
        document.getElementById("newCustomerId").value
    );

    const totalAmount = Number(
        document.getElementById("newTotalAmount").value
    );

    const status =
        document.getElementById("newStatus").value;

    // Validate customer ID
    if (!Number.isInteger(customerId) || customerId <= 0) {
        alert("Customer ID must be a positive integer.");
        return;
    }

    // Validate total amount
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
        alert("Total amount must be greater than zero.");
        return;
    }

    const orderData = {
        customerId,
        totalAmount,
        status
    };

    const submitButton =
        event.currentTarget.querySelector(
            'button[type="submit"]'
        );

    submitButton.disabled = true;

    try {
        await orderApi.createOrder(orderData);

        closeOrderModal();

        document.getElementById("filterForm").reset();

        alert("Order created successfully!");

    } catch (error) {
        console.error(error);
        alert(error.message);
    } finally {
        submitButton.disabled = false;
    }
}


// Open update status modal
function openStatusModal(order) {

    document.getElementById("updateOrderId").value =
        order.orderId;

    document.getElementById("displayOrderId").value =
        order.orderId;

    document.getElementById("currentStatus").value =
        order.status;

    document.getElementById("updatedStatus").value =
        "Confirmed";

    document.getElementById("statusModal").showModal();
}

// Close update status modal
function closeStatusModal() {
    document.getElementById("statusModal").close();
}

// Handle update status
async function handleUpdateStatus(event) {

    event.preventDefault();

    const orderId = Number(
        document.getElementById("updateOrderId").value
    );

    const status =
        document.getElementById("updatedStatus").value;

    const submitButton =
        event.currentTarget.querySelector(
            'button[type="submit"]'
        );

    submitButton.disabled = true;

    try {

        await orderApi.updateOrderStatus(orderId, status);

        closeStatusModal();

        await loadOrders({
            customerId:
                document.getElementById("customerId").value,

            fromDate:
                document.getElementById("fromDate").value,

            toDateExclusive:
                document.getElementById("toDate").value
                    ? getNextDate(
                        document.getElementById("toDate").value
                    )
                    : ""
        });

        alert("Order status updated successfully!");

    } catch (error) {

        console.error(error);
        alert(error.message);

    } finally {

        submitButton.disabled = false;

    }
}


// Initialize application
document.addEventListener("DOMContentLoaded", () => {

    // Filter orders
    document.getElementById("filterForm")
        .addEventListener("submit", handleSearch);

    document.getElementById("filterForm")
        .addEventListener("reset", handleReset);

    // Create order
    document.getElementById("createOrderBtn")
        .addEventListener("click", openOrderModal);

    document.getElementById("closeModalBtn")
        .addEventListener("click", closeOrderModal);

    document.getElementById("cancelOrderBtn")
        .addEventListener("click", closeOrderModal);

    document.getElementById("createOrderForm")
        .addEventListener("submit", handleCreateOrder);

    // Update order status
    document.getElementById("closeStatusBtn")
        .addEventListener("click", closeStatusModal);

    document.getElementById("cancelStatusBtn")
        .addEventListener("click", closeStatusModal);

    document.getElementById("updateStatusForm")
        .addEventListener("submit", handleUpdateStatus);

    // Load initial data
    loadOrders();
});


