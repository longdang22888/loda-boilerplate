-- 0002_connector_support.sql — hỗ trợ upsert provider_accounts theo
-- (user_id, provider, account_label) trong OAuth callback / connect actions.
-- Chạy trong Supabase SQL Editor ngay sau 0001 (chưa có dữ liệu nên an toàn).

create unique index if not exists idx_provider_accounts_user_provider_label
  on public.provider_accounts (user_id, provider, account_label);
