-- 0010_ai_providers.sql — BYOK key riêng từng user cho module ai-providers.
-- Tách khỏi provider_accounts để không phụ thuộc module connectors.
-- Chỉ service_role ghi; user chỉ đọc key đã che của mình.

create table public.user_ai_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null,
  key_hint text not null,
  encrypted_api_key text not null,
  default_model text,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

alter table public.user_ai_keys enable row level security;

drop policy if exists "Users view own ai keys" on public.user_ai_keys;
create policy "Users view own ai keys" on public.user_ai_keys
  for select using (auth.uid() = user_id);
-- Không mở insert/update/delete cho user → mọi ghi đi qua Server Action.
