
-- WITH INDEX: Topic 4 - Orders Index Performance

DO $$
BEGIN
    IF (SELECT COUNT(*) FROM public.orders) <> 100000 THEN
        RAISE EXCEPTION 'Benchmark requires exactly 100,000 orders';
    END IF;
END
$$;

-- Create composite index
CREATE INDEX IF NOT EXISTS idx_topic4_bench_orders_customer_created
ON public.orders (customer_id, created_at DESC, order_id DESC);

-- Update statistics
ANALYZE public.orders;

-- Run benchmark query
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    order_id,
    customer_id,
    created_at,
    status,
    total_amount
FROM public.orders
WHERE customer_id = 101
  AND created_at >= TIMESTAMP '2026-01-01 00:00:00'
  AND created_at < TIMESTAMP '2027-01-01 00:00:00'
ORDER BY created_at DESC, order_id DESC
LIMIT 20;
