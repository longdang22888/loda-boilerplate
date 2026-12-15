-- 0007_email_logs.sql — sổ chống gửi trùng transactional email.
-- Cron/webhook ghi 1 dòng mỗi lần gửi theo unique (kind, ref_key) nên chạy
-- lặp trong ngày cũng không bao giờ spam user. Chỉ service_role ghi được.

create table public.email_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('receipt', 'renewal_3d', 'plan_expired')),
  ref_key text not null,
  status text not null check (status in ('sent', 'failed', 'skipped')),
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  unique (kind, ref_key)
);

create index if not exists idx_email_logs_user_id
  on public.email_logs (user_id);

alter table public.email_logs enable row level security;
-- Không mở policy cho user → chỉ service_role (backend) ghi/đọc được.
