-- Chạy trong pgAdmin trước và sau các request. Seed mới có 20 đơn, 36 chi tiết.
-- Sau đúng một lần tạo thành công trong Orders.Hung.http có 21 đơn và 38 chi tiết.
SELECT (SELECT COUNT(*) FROM public.orders) AS orders,
       (SELECT COUNT(*) FROM public.order_items) AS item_lines;

-- Đối chiếu ID thực tế với POST. Hiện các đơn mới ngoài 20 đơn mẫu.
SELECT o.order_id, o.customer_id, o.order_status, p.product_name,
       i.quantity, i.unit_price, i.line_total, o.total_amount
FROM public.orders o
JOIN public.order_items i USING (order_id)
JOIN public.products p USING (product_id)
WHERE o.order_id > 20
ORDER BY o.order_id DESC, i.product_id;

-- Phải trả 0 dòng. Phát hiện đơn thiếu chi tiết hoặc lệch tổng tiền.
SELECT o.order_id, o.total_amount, SUM(i.line_total) AS actual_total
FROM public.orders o LEFT JOIN public.order_items i USING (order_id)
GROUP BY o.order_id
HAVING COUNT(i.order_item_id) = 0 OR o.total_amount <> SUM(i.line_total);
