DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.orders LIMIT 1) THEN
        RAISE EXCEPTION 'Du lieu da duoc tao. Hay chay lai 01_schema.sql truoc khi chay 02_seed.sql.';
    END IF;
END $$;

BEGIN;

INSERT INTO public.customers (full_name, email, phone, city, created_at)
SELECT
    'Customer ' || n,
    'customer' || n || '@example.com',
    '09' || LPAD(n::TEXT, 8, '0'),
    (ARRAY['Ho Chi Minh City', 'Ha Noi', 'Da Nang', 'Can Tho', 'Hai Phong'])[((n - 1) % 5) + 1],
    TIMESTAMP '2024-12-31 00:00:00' - (((n * 7) % 730) * INTERVAL '1 day')
FROM generate_series(1, 5000) AS s(n);

INSERT INTO public.products (product_name, category, unit_price, stock_qty)
SELECT
    (ARRAY['Laptop', 'Smartphone', 'Keyboard', 'Headset', 'Monitor'])[((n - 1) % 5) + 1] || ' Model ' || n,
    (ARRAY['Laptop', 'Smartphone', 'Keyboard', 'Headset', 'Monitor'])[((n - 1) % 5) + 1],
    (100000 + (((n * 73) % 200) * 50000))::NUMERIC(12, 2),
    50 + ((n * 19) % 500)
FROM generate_series(1, 200) AS s(n);

INSERT INTO public.orders (customer_id, created_at, status, total_amount, shipping_address, note)
SELECT
    ((n * 37) % 5000) + 1,
    TIMESTAMP '2025-01-01 00:00:00' + (((n * 97) % 725) * INTERVAL '1 day') + (((n * 53) % 1440) * INTERVAL '1 minute'),
    CASE
        WHEN ((n * 31) % 101) < 50 THEN 'Completed'
        WHEN ((n * 31) % 101) < 65 THEN 'Pending'
        WHEN ((n * 31) % 101) < 80 THEN 'Confirmed'
        WHEN ((n * 31) % 101) < 90 THEN 'Shipping'
        ELSE 'Cancelled'
    END,
    0,
    'No. ' || (((n * 19) % 300) + 1) || ', ' ||
    (ARRAY['Le Loi St, Ho Chi Minh City', 'Trang Tien St, Ha Noi', 'Bach Dang St, Da Nang', 'Hoa Binh Ave, Can Tho', 'Lach Tray St, Hai Phong'])[((n - 1) % 5) + 1],
    CASE WHEN n % 10 = 0 THEN 'Deliver during office hours' ELSE NULL END
FROM generate_series(1, 100000) AS s(n);

INSERT INTO public.order_items (order_id, product_id, quantity, unit_price)
SELECT
    o.order_id,
    p.product_id,
    ((o.order_id * 3) % 4) + 1,
    p.unit_price
FROM public.orders AS o
INNER JOIN public.products AS p
    ON p.product_id = ((o.order_id * 17) % 200) + 1;

INSERT INTO public.order_items (order_id, product_id, quantity, unit_price)
SELECT
    o.order_id,
    p.product_id,
    ((o.order_id * 5) % 3) + 1,
    p.unit_price
FROM public.orders AS o
INNER JOIN public.products AS p
    ON p.product_id = ((o.order_id * 29 + 1) % 200) + 1
WHERE o.order_id % 2 = 0;

UPDATE public.orders AS o
SET total_amount = s.total_amount
FROM (
    SELECT order_id, SUM(line_total) AS total_amount
    FROM public.order_items
    GROUP BY order_id
) AS s
WHERE s.order_id = o.order_id;

COMMIT;

ANALYZE public.customers, public.products, public.orders, public.order_items;

SELECT 'customers' AS table_name, COUNT(*) AS row_count FROM public.customers
UNION ALL
SELECT 'products', COUNT(*) FROM public.products
UNION ALL
SELECT 'orders', COUNT(*) FROM public.orders
UNION ALL
SELECT 'order_items', COUNT(*) FROM public.order_items;

SELECT status, COUNT(*) AS total_orders
FROM public.orders
GROUP BY status
ORDER BY total_orders DESC;

SELECT MIN(created_at) AS min_created_at, MAX(created_at) AS max_created_at
FROM public.orders;

SELECT COUNT(*) AS orders_for_customer_101
FROM public.orders
WHERE customer_id = 101;

SELECT COUNT(*) AS recent_orders_since_yesterday
FROM public.orders
WHERE created_at >= NOW() - INTERVAL '1 day';

SELECT COUNT(*) AS june_2026_completed_orders
FROM public.orders
WHERE created_at >= TIMESTAMP '2026-06-01 00:00:00'
  AND created_at <  TIMESTAMP '2026-07-01 00:00:00'
  AND status = 'Completed';