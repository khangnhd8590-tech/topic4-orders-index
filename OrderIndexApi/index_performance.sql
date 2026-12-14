
-- =========================================
-- TOPIC 4: ORDERS INDEX PERFORMANCE
-- =========================================

-- 1. Create indexes
CREATE INDEX IF NOT EXISTS idx_orders_customer_id
ON orders(customer_id);

CREATE INDEX IF NOT EXISTS idx_orders_created_at
ON orders(created_at);


-- 2. Check existing indexes
SELECT
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
AND tablename = 'orders'
ORDER BY indexname;


-- 3. Test query using customer_id
EXPLAIN ANALYZE
SELECT *
FROM orders
WHERE customer_id = 101;


-- 4. Test query using created_at
EXPLAIN ANALYZE
SELECT *
FROM orders
WHERE created_at >= NOW() - INTERVAL '1 day';


-- 5. Test without Index
SET enable_indexscan = OFF;
SET enable_bitmapscan = OFF;

EXPLAIN ANALYZE
SELECT *
FROM orders
WHERE customer_id = 101;


-- 6. Restore PostgreSQL settings
RESET enable_indexscan;
RESET enable_bitmapscan;


-- 7. Count total orders
SELECT COUNT(*) AS total_orders
FROM orders;


-- 8. Check table and index size
SELECT
    pg_size_pretty(pg_total_relation_size('orders')) AS total_size,
    pg_size_pretty(pg_relation_size('orders')) AS table_size,
    pg_size_pretty(pg_indexes_size('orders')) AS index_size;
