-- Run in the separate 100,000-order benchmark database.
DO $$
BEGIN
    IF (SELECT count(*) FROM public.orders) <> 100000 THEN
        RAISE EXCEPTION 'Benchmark requires exactly 100,000 orders';
    END IF;
END
$$;

-- Keep the primary key. Remove only the benchmark index.
DROP INDEX IF EXISTS public.idx_topic4_bench_orders_customer_created;
ANALYZE public.orders;

-- Run this block separately to record each measurement.
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, customer_id, created_at, order_status, total_amount
FROM public.orders
WHERE customer_id = 101
  AND created_at >= TIMESTAMPTZ '2026-01-01 00:00:00+07'
  AND created_at <  TIMESTAMPTZ '2027-01-01 00:00:00+07'
ORDER BY created_at DESC, order_id DESC
LIMIT 20;
