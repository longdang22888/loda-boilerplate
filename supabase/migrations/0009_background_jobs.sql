-- 0009_background_jobs.sql — hàng đợi việc nền, v1 chạy in-process.
-- Không cần Redis: API enqueue rồi dispatcher chạy ngay trên Node.
-- Chỉ service_role ghi/cập nhật; user chỉ đọc job của mình (+ realtime).

create table public.background_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  type text not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  progress integer not null default 0 check (progress >= 0),
  total integer not null default 0 check (total >= 0),
  message text,
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  error text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_background_jobs_user_created
  on public.background_jobs (user_id, created_at desc);
create index if not exists idx_background_jobs_project_created
  on public.background_jobs (project_id, created_at desc);
create index if not exists idx_background_jobs_status_created
  on public.background_jobs (status, created_at);

alter table public.background_jobs enable row level security;

drop policy if exists "Users view own background jobs"
  on public.background_jobs;
create policy "Users view own background jobs" on public.background_jobs
  for select using (auth.uid() = user_id);
-- Không mở insert/update/delete cho user → chỉ service_role cập nhật job.

-- Realtime cho JobProgressBanner (idempotent như 0006).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'background_jobs'
  ) then
    alter publication supabase_realtime add table public.background_jobs;
  end if;
end
$$;
