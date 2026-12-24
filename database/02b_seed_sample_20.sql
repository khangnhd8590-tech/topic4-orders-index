BEGIN;

INSERT INTO customers (customer_id, full_name, email, phone, city) VALUES
    (1, 'Nguyen Van An', 'an.nguyen@example.com', '0901000001', 'Ho Chi Minh'),
    (2, 'Tran Thi Bich', 'bich.tran@example.com', '0901000002', 'Ha Noi'),
    (3, 'Le Minh Cuong', 'cuong.le@example.com', '0901000003', 'Da Nang'),
    (4, 'Pham Gia Han', 'han.pham@example.com', '0901000004', 'Can Tho'),
    (5, 'Vo Quoc Khanh', 'khanh.vo@example.com', '0901000005', 'Ho Chi Minh')
ON CONFLICT (customer_id) DO NOTHING;

INSERT INTO products (product_id, product_name, category, unit_price, stock_qty) VALUES
    (1, 'Logitech G102 Lightsync Mouse', 'Mouse', 399000.00, 120),
    (2, 'Razer DeathAdder Essential Mouse', 'Mouse', 590000.00, 85),
    (3, 'Keychron K2 Mechanical Keyboard', 'Keyboard', 1890000.00, 45),
    (4, 'Akko 3087 Wireless Keyboard', 'Keyboard', 1290000.00, 60),
    (5, 'HyperX Cloud II Headset', 'Headset', 1990000.00, 40),
    (6, 'Sony WH-CH520 Wireless Headset', 'Headset', 1190000.00, 55),
    (7, 'LG 24MR400 24-inch IPS Monitor', 'Monitor', 2490000.00, 30),
    (8, 'Dell P2422H 24-inch FHD Monitor', 'Monitor', 4190000.00, 20)
ON CONFLICT (product_id) DO NOTHING;

INSERT INTO orders (order_id, customer_id, created_at, order_status, total_amount) VALUES
    (1, 1, '2026-12-01 09:15:00+07', 'Completed', 0.00),
    (2, 2, '2026-12-02 14:20:00+07', 'Completed', 0.00),
    (3, 3, '2026-12-03 10:05:00+07', 'Shipping', 0.00),
    (4, 4, '2026-12-04 16:40:00+07', 'Confirmed', 0.00),
    (5, 5, '2026-12-05 11:30:00+07', 'Pending', 0.00),
    (6, 1, '2026-12-06 08:50:00+07', 'Completed', 0.00),
    (7, 2, '2026-12-07 19:10:00+07', 'Cancelled', 0.00),
    (8, 3, '2026-12-08 13:25:00+07', 'Completed', 0.00),
    (9, 4, '2026-12-09 15:45:00+07', 'Shipping', 0.00),
    (10, 5, '2026-12-10 09:00:00+07', 'Confirmed', 0.00),
    (11, 1, '2026-12-11 17:15:00+07', 'Pending', 0.00),
    (12, 2, '2026-12-12 10:30:00+07', 'Completed', 0.00),
    (13, 3, '2026-12-13 20:00:00+07', 'Shipping', 0.00),
    (14, 4, '2026-12-14 12:10:00+07', 'Completed', 0.00),
    (15, 5, '2026-12-15 14:55:00+07', 'Confirmed', 0.00),
    (16, 1, '2026-12-16 11:20:00+07', 'Cancelled', 0.00),
    (17, 2, '2026-12-17 16:05:00+07', 'Pending', 0.00),
    (18, 3, '2026-12-18 09:40:00+07', 'Completed', 0.00),
    (19, 4, '2026-12-19 18:25:00+07', 'Shipping', 0.00),
    (20, 5, '2026-12-20 15:15:00+07', 'Pending', 0.00)
ON CONFLICT (order_id) DO NOTHING;

INSERT INTO order_items (order_id, product_id, quantity, unit_price)
SELECT v.order_id, p.product_id, v.quantity, p.unit_price
FROM (VALUES
    (1, 1, 2),
    (1, 3, 1),
    (2, 7, 1),
    (2, 2, 1),
    (3, 5, 1),
    (4, 4, 1),
    (4, 1, 1),
    (4, 6, 1),
    (5, 8, 1),
    (5, 3, 1),
    (6, 2, 2),
    (7, 6, 1),
    (8, 7, 2),
    (8, 4, 1),
    (9, 1, 3),
    (9, 5, 1),
    (10, 8, 1),
    (11, 3, 1),
    (11, 2, 1),
    (12, 4, 2),
    (13, 6, 2),
    (13, 1, 1),
    (14, 8, 1),
    (14, 5, 1),
    (15, 7, 1),
    (15, 3, 1),
    (15, 1, 1),
    (16, 2, 1),
    (17, 5, 2),
    (18, 4, 1),
    (18, 7, 1),
    (19, 6, 1),
    (19, 2, 1),
    (19, 3, 1),
    (20, 8, 1),
    (20, 1, 2)
) AS v(order_id, product_id, quantity)
JOIN products p ON p.product_id = v.product_id
ON CONFLICT (order_id, product_id) DO NOTHING;

UPDATE orders o
SET total_amount = sub.calc_total
FROM (
    SELECT order_id, SUM(quantity * unit_price) AS calc_total
    FROM order_items
    GROUP BY order_id
) sub
WHERE o.order_id = sub.order_id;

SELECT setval(pg_get_serial_sequence('customers', 'customer_id'), COALESCE((SELECT MAX(customer_id) FROM customers), 1), true);
SELECT setval(pg_get_serial_sequence('products', 'product_id'), COALESCE((SELECT MAX(product_id) FROM products), 1), true);
SELECT setval(pg_get_serial_sequence('orders', 'order_id'), COALESCE((SELECT MAX(order_id) FROM orders), 1), true);
SELECT setval(pg_get_serial_sequence('order_items', 'order_item_id'), COALESCE((SELECT MAX(order_item_id) FROM order_items), 1), true);

COMMIT;