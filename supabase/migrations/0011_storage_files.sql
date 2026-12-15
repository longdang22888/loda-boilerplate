-- 0011_storage_files.sql — metadata file upload qua Signed URL.
-- File không qua RAM server: client PUT trực tiếp lên Storage.
-- Chỉ service_role ghi; user chỉ đọc metadata của mình.

create table public.stored_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  bucket text not null,
  storage_path text not null unique,
  original_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  status text not null default 'pending'
    check (status in ('pending', 'ready', 'deleted')),
  created_at timestamptz not null default now()
);

create index if not exists idx_stored_files_user_created
  on public.stored_files (user_id, created_at desc);
create index if not exists idx_stored_files_project_created
  on public.stored_files (project_id, created_at desc);

alter table public.stored_files enable row level security;

drop policy if exists "Users view own stored files" on public.stored_files;
create policy "Users view own stored files" on public.stored_files
  for select using (auth.uid() = user_id);
-- Mọi tạo/xóa đi qua API server (admin client) để kiểm soát MIME/dung lượng.
