-- 0001_initial_schema.sql — loda-boilerplate
-- Chạy trong Supabase SQL Editor (xác minh trigger khi chạy thật — xem contract §2).

-- 1. Profiles (Mở rộng từ auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  plan text not null default 'free' check (plan in ('free', 'pro', 'agency')),
  credits_balance integer not null default 100,
  plan_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Projects (Mô hình User -> Project -> Connectors)
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  domain text,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Provider Accounts (Lớp 1 - Cấp User: giữ OAuth token hoặc thông tin đăng nhập đã mã hóa)
create table public.provider_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('gsc', 'ga4', 'wordpress', 'woocommerce')),
  account_label text not null, -- VD: seo@company.com hoặc https://myshop.vn
  encrypted_credentials text not null, -- Chuỗi mã hóa AES-256-GCM (iv:tag:ciphertext)
  scopes text[],
  status text not null default 'connected' check (status in ('connected', 'expired', 'error')),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Project Connections (Lớp 2 - Cấp Project: gán site/property cụ thể vào Project)
create table public.project_connections (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  provider_account_id uuid not null references public.provider_accounts(id) on delete cascade,
  provider text not null check (provider in ('gsc', 'ga4', 'wordpress', 'woocommerce')),
  resource_id text not null, -- VD: sc-domain:weba.com, properties/123456, https://weba.com
  resource_name text not null,
  is_enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, provider, resource_id)
);

-- 5. Billing Orders (Thanh toán SePay / PayOS)
create table public.billing_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_code text not null unique, -- VD: LODA8F3A21 (Nội dung chuyển khoản VietQR)
  package_id text not null, -- VD: pro_monthly, credits_500
  amount_vnd integer not null check (amount_vnd > 0),
  gateway text not null check (gateway in ('sepay', 'payos')),
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'failed')),
  gateway_tx_id text unique, -- Chống xử lý trùng webhook (Idempotency)
  webhook_payload jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

-- 6. Agent Runs (Log sử dụng AI & Tool Calls)
create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  model text not null,
  tools_used text[] not null default '{}',
  credits_spent integer not null default 0,
  status text not null default 'completed' check (status in ('running', 'completed', 'failed')),
  error_message text,
  created_at timestamptz not null default now()
);

-- Indexes
create index idx_projects_user_id on public.projects(user_id);
create index idx_provider_accounts_user_id on public.provider_accounts(user_id);
create index idx_project_connections_project_id on public.project_connections(project_id);
create index idx_billing_orders_user_id on public.billing_orders(user_id);

-- Trigger tự động tạo Profile + Project mặc định khi user đăng ký mới
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'avatar_url'
  );

  insert into public.projects (user_id, name)
  values (new.id, 'My First Project');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bật Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.provider_accounts enable row level security;
alter table public.project_connections enable row level security;
alter table public.billing_orders enable row level security;
alter table public.agent_runs enable row level security;

-- Policies
create policy "Users view own profile" on public.profiles
  for select using (auth.uid() = id);
create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = id);

create policy "Users manage own projects" on public.projects
  for all using (auth.uid() = user_id);

create policy "Users manage own provider accounts" on public.provider_accounts
  for all using (auth.uid() = user_id);

create policy "Users manage connections of own projects" on public.project_connections
  for all using (
    exists (
      select 1 from public.projects p
      where p.id = project_connections.project_id and p.user_id = auth.uid()
    )
  );

create policy "Users view own billing orders" on public.billing_orders
  for select using (auth.uid() = user_id);

create policy "Users view own agent runs" on public.agent_runs
  for select using (auth.uid() = user_id);
