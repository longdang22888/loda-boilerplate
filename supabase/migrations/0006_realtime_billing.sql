-- 0006_realtime_billing.sql — bật Realtime cho billing_orders để UI
-- /billing tự chuyển trạng thái paid (UI đã subscribe postgres_changes).
-- Chạy sau 0004. Idempotent: bỏ qua nếu bảng đã trong publication.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'billing_orders'
  ) then
    alter publication supabase_realtime add table public.billing_orders;
  end if;
end
$$;
