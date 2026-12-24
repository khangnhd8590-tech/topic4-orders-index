SELECT 'customers' AS table_name, COUNT(*) AS row_count FROM customers
UNION ALL
SELECT 'products', COUNT(*) FROM products
UNION ALL
SELECT 'orders', COUNT(*) FROM orders
UNION ALL
SELECT 'order_items', COUNT(*) FROM order_items;

SELECT o.order_id, o.customer_id, o.order_status
FROM orders o
LEFT JOIN order_items oi ON oi.order_id = o.order_id
WHERE oi.order_item_id IS NULL;

SELECT
    o.order_id,
    o.total_amount,
    COALESCE(SUM(oi.line_total), 0) AS expected_total
FROM orders o
LEFT JOIN order_items oi ON oi.order_id = o.order_id
GROUP BY o.order_id, o.total_amount
HAVING o.total_amount <> COALESCE(SUM(oi.line_total), 0);

SELECT
    o.order_id,
    c.full_name,
    o.order_status,
    o.created_at,
    COUNT(oi.order_item_id) AS item_lines,
    o.total_amount
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
JOIN order_items oi ON oi.order_id = o.order_id
GROUP BY o.order_id, c.full_name, o.order_status, o.created_at, o.total_amount
ORDER BY o.order_id;