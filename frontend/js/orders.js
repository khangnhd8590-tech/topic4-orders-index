"use strict";

const $ = id => document.getElementById(id);
const money = value => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(value));
const dateText = value => new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
let page = 1;
let pageSize = 20;
let filters = {};
let products = [];
let cart = new Map();
let requestId = 0;
let catalogReady = false;
let creating = false;

function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function button(text, handler, disabled = false) {
    const node = element("button", text, "btn secondary small");
    node.type = "button";
    node.disabled = disabled;
    node.addEventListener("click", handler);
    return node;
}

function cell(row, value) {
    const td = row.insertCell();
    if (value instanceof Node) td.append(value);
    else td.textContent = value ?? "—";
    return td;
}

function emptyRow(body, columns, message) {
    const row = body.insertRow();
    const td = row.insertCell();
    td.colSpan = columns;
    td.className = "empty";
    td.textContent = message;
}

function notice(message, error = false) {
    $("notice").textContent = message;
    $("notice").classList.toggle("error", error);
    $("notice").hidden = !message;
}

function badge(status) {
    const node = element("span", status, "status");
    if (Object.hasOwn(statusTransitions, status)) node.classList.add("status-" + status.toLowerCase());
    return node;
}

// Orders: filtering is performed by the service, then one page is rendered.
async function loadOrders() {
    const id = ++requestId;
    $("prevPage").disabled = $("nextPage").disabled = true;
    $("resultCount").textContent = "Loading…";
    try {
        const result = await orderApi.getOrders(filters, page, pageSize);
        if (id !== requestId) return;
        const maxPage = Math.max(1, Math.ceil(result.totalCount / pageSize));
        if (result.totalCount !== null && page > maxPage) {
            page = maxPage;
            return loadOrders();
        }
        renderOrders(result);
        return true;
    } catch (error) {
        if (id !== requestId) return;
        $("orderTableBody").replaceChildren();
        emptyRow($("orderTableBody"), 6, "Unable to load orders.");
        $("resultCount").textContent = "Error";
        $("pageInfo").textContent = "";
        for (const id of ["totalOrders", "pendingOrders", "completedOrders", "pageValue"]) $(id).textContent = "—";
        notice(error.message, true);
        return false;
    }
}

function renderOrders(result) {
    const list = result.items;
    const body = $("orderTableBody");
    body.replaceChildren();
    if (!list.length) emptyRow(body, 6, "No matching orders.");
    for (const order of list) {
        const row = body.insertRow();
        cell(row, "#" + order.orderId);
        const customer = element("div", order.customerName || "Customer " + order.customerId);
        if (order.customerName) customer.append(element("span", "ID: " + order.customerId, "sub"));
        cell(row, customer);
        cell(row, dateText(order.createdAt));
        cell(row, badge(order.status));
        cell(row, money(order.totalAmount));
        const actions = element("div", undefined, "actions");
        actions.append(
            button("Summary", () => showDetails(order)),
            button("Update", () => openStatus(order), !(statusTransitions[order.status] || []).length)
        );
        cell(row, actions);
    }
    $("totalOrders").textContent = result.totalCount.toLocaleString();
    $("pendingOrders").textContent = list.filter(o => o.status === "Pending").length;
    $("completedOrders").textContent = list.filter(o => o.status === "Completed").length;
    $("pageValue").textContent = money(list.reduce((sum, o) => sum + Number(o.totalAmount), 0));
    $("resultCount").textContent = result.totalCount.toLocaleString() + " loaded matching orders" +
        (result.potentiallyLimited ? " (50-row API limit reached)" : "");
    const start = list.length ? (page - 1) * pageSize + 1 : 0;
    const end = list.length ? start + list.length - 1 : 0;
    $("pageInfo").textContent = "Showing " + start + "–" + end + " of " + result.totalCount.toLocaleString() + " loaded";
    $("prevPage").disabled = page <= 1;
    $("nextPage").disabled = page * pageSize >= result.totalCount;
}

function nextDate(value) {
    const date = new Date(value + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
}

function searchOrders(event) {
    event.preventDefault();
    const fromDate = $("fromDate").value;
    const toDate = $("toDate").value;
    if (fromDate && toDate && fromDate > toDate) return notice("To date must not precede From date.", true);
    notice("");
    filters = {
        customerId: $("customerId").value, fromDate,
        toDateExclusive: toDate ? nextDate(toDate) : "",
        status: $("filterStatus").value
    };
    page = 1;
    loadOrders();
}

function resetFilters() {
    filters = {};
    page = 1;
    notice("");
    loadOrders();
}

// Navigation
async function showView(view) {
    $("ordersView").hidden = view !== "orders";
    $("createView").hidden = view !== "create";
    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.toggle("active", link.dataset.view === view);
        if (link.dataset.view === view) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    });
    notice("");
    if (view === "create") return loadCatalog();
    return loadOrders();
}

function navigate(view) {
    if (location.hash === "#" + view) showView(view);
    else location.hash = view;
}

async function loadCatalog() {
    catalogReady = false;
    $("submitOrder").disabled = true;
    try {
        products = await orderApi.getProducts();
        catalogReady = true;
        const categorySelect = $("productCategory");
        const category = categorySelect.value;
        categorySelect.replaceChildren(new Option("All categories", ""));
        for (const name of [...new Set(products.map(p => p.category))].sort()) categorySelect.add(new Option(name, name));
        categorySelect.value = category;
        for (const productId of cart.keys()) {
            const product = products.find(p => p.productId === productId);
            if (!product || product.stockQty < 1) cart.delete(productId);
            else cart.set(productId, Math.min(cart.get(productId), product.stockQty));
        }
        renderProducts();
        renderCart();
    } catch (error) {
        products = [];
        catalogReady = false;
        renderCart();
        $("productGrid").replaceChildren();
        emptyRow($("productGrid"), 4, "Unable to load products.");
        $("submitOrder").disabled = true;
        notice(error.message, true);
    }
}

function renderProducts() {
    const query = $("productSearch").value.trim().toLowerCase();
    const category = $("productCategory").value;
    const list = products.filter(p => p.productName.toLowerCase().includes(query) && (!category || p.category === category));
    const body = $("productGrid");
    body.replaceChildren();
    $("productCount").textContent = list.length + " products";
    if (!list.length) emptyRow(body, 4, "No matching products.");
    for (const p of list) {
        const row = body.insertRow();
        const name = element("div", p.productName);
        name.append(element("span", p.category + " · #" + p.productId, "sub"));
        cell(row, name);
        cell(row, money(p.unitPrice));
        cell(row, p.stockQty);
        cell(row, button("+ Add", () => {
            if (creating) return;
            const quantity = (cart.get(p.productId) || 0) + 1;
            if (quantity > p.stockQty) return notice("Not enough stock.", true);
            cart.set(p.productId, quantity);
            renderCart();
            renderProducts();
        }, creating || (cart.get(p.productId) || 0) >= p.stockQty));
    }
}

function renderCart() {
    const container = $("cartItems");
    container.replaceChildren();
    let total = 0;
    if (!cart.size) container.append(element("p", "No products selected.", "muted"));
    for (const [productId, quantity] of cart) {
        const p = products.find(product => product.productId === productId);
        if (!p) continue;
        const row = element("div", undefined, "cart-row");
        const info = element("div", p.productName);
        info.append(element("small", money(p.unitPrice * quantity)));
        const input = element("input");
        Object.assign(input, { type: "number", min: 1, max: p.stockQty, step: 1, value: quantity });
        input.disabled = creating;
        input.setAttribute("aria-label", "Quantity for " + p.productName);
        input.addEventListener("change", () => {
            const value = Number(input.value);
            if (!Number.isInteger(value) || value < 1 || value > p.stockQty) {
                input.value = quantity;
                return notice("Quantity must be between 1 and " + p.stockQty + ".", true);
            }
            cart.set(productId, value);
            renderCart();
            renderProducts();
        });
        const remove = button("Remove", () => {
            if (creating) return;
            cart.delete(productId);
            renderCart();
            renderProducts();
        }, creating);
        row.append(info, input, remove);
        container.append(row);
        total += p.unitPrice * quantity;
    }
    $("cartTotal").textContent = money(total);
    $("submitOrder").disabled = !catalogReady || !cart.size || creating;
}

async function createOrder(event) {
    event.preventDefault();
    if (creating) return;
    if (!catalogReady || !cart.size) return notice("Add at least one product.", true);
    const customerId = Number($("newCustomerId").value);
    if (!Number.isInteger(customerId) || customerId < 1 || customerId > 2147483647) {
        return notice("Enter a valid customer ID.", true);
    }
    creating = true;
    $("newCustomerId").disabled = true;
    renderCart();
    renderProducts();
    try {
        const data = {
            customerId,
            items: Array.from(cart, ([productId, quantity]) => ({ productId, quantity }))
        };
        const order = await orderApi.createOrder(data);
        cart.clear();
        $("createOrderForm").reset();
        $("filterForm").reset();
        filters = {};
        page = 1;
        history.replaceState(null, "", "#orders");
        const loaded = await showView("orders");
        notice("Order #" + order.orderId + " created. Total: " + money(order.totalAmount) +
            (loaded ? "" : ". Order saved, but the list could not refresh."), !loaded);
    } catch (error) {
        notice(error.message, true);
    } finally {
        creating = false;
        $("newCustomerId").disabled = false;
        renderCart();
        renderProducts();
    }
}

// This is a summary from GET /api/orders, not a line-item detail endpoint.
function showDetails(order) {
    const content = $("detailContent");
    content.replaceChildren();
    const meta = element("div", undefined, "detail-meta");
    for (const [label, value] of [
        ["Order ID", "#" + order.orderId],
        ["Customer ID", order.customerId],
        ["Created at (Vietnam)", dateText(order.createdAt)],
        ["Status", order.status]
    ]) {
        const item = element("div");
        item.append(element("small", label), element("span", value));
        meta.append(item);
    }
    const total = element("p", "Total: " + money(order.totalAmount), "summary-total");
    const hint = element("p", "Line items are not available from the current order list API.", "muted");
    hint.style.marginTop = "12px";
    content.append(meta, total, hint);
    $("detailModal").showModal();
}

function openStatus(order) {
    $("updateOrderId").value = order.orderId;
    $("currentStatus").textContent = "Order #" + order.orderId + " · Current status: " + order.status;
    const select = $("updatedStatus");
    select.replaceChildren();
    for (const status of statusTransitions[order.status] || []) select.add(new Option(status, status));
    if (select.options.length) $("statusModal").showModal();
}

async function updateStatus(event) {
    event.preventDefault();
    const submit = event.currentTarget.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
        await orderApi.updateOrderStatus(Number($("updateOrderId").value), $("updatedStatus").value);
        $("statusModal").close();
        const loaded = await loadOrders();
        notice(loaded ? "Order status updated." : "Status saved, but the list could not refresh.", !loaded);
    } catch (error) {
        $("statusModal").close();
        notice(error.message, true);
    } finally { submit.disabled = false; }
}

document.addEventListener("DOMContentLoaded", () => {
    $("modeLabel").textContent = "PostgreSQL API";
    document.querySelectorAll(".nav-link").forEach(link => link.addEventListener("click", () => navigate(link.dataset.view)));
    document.querySelectorAll("[data-close]").forEach(btn => btn.addEventListener("click", () => $(btn.dataset.close).close()));
    $("newOrderBtn").addEventListener("click", () => navigate("create"));
    $("backBtn").addEventListener("click", () => navigate("orders"));
    $("filterForm").addEventListener("submit", searchOrders);
    $("filterForm").addEventListener("reset", resetFilters);
    $("prevPage").addEventListener("click", () => { if (page > 1) { page--; loadOrders(); } });
    $("nextPage").addEventListener("click", () => { page++; loadOrders(); });
    $("pageSize").addEventListener("change", () => { pageSize = Number($("pageSize").value); page = 1; loadOrders(); });
    $("productSearch").addEventListener("input", renderProducts);
    $("productCategory").addEventListener("change", renderProducts);
    $("createOrderForm").addEventListener("submit", createOrder);
    $("updateStatusForm").addEventListener("submit", updateStatus);
    const route = () => showView(location.hash === "#create" ? "create" : "orders");
    window.addEventListener("hashchange", route);
    route();
});
