-- 0012_team_rbac.sql — mời thành viên vào project, phân quyền owner/admin/member.
-- Tương thích ngược: backfill owner từ projects.user_id + trigger cho project mới.

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index if not exists idx_project_members_user
  on public.project_members (user_id);

create table public.project_invitations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin', 'member')),
  token_hash text not null unique,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- Backfill: chủ project hiện tại thành owner.
insert into public.project_members (project_id, user_id, role)
  select id, user_id, 'owner' from public.projects
  on conflict do nothing;

-- Project mới tự có owner.
create or replace function public.add_project_owner()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.project_members (project_id, user_id, role)
    values (new.id, new.user_id, 'owner')
    on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_project_created_add_owner on public.projects;
create trigger on_project_created_add_owner
  after insert on public.projects
  for each row execute function public.add_project_owner();

-- Helper tránh đệ quy RLS (security definer đọc thẳng project_members).
create or replace function public.has_project_role(
  p_project_id uuid,
  p_min_role text
)
returns boolean
language plpgsql
security definer set search_path = ''
as $$
declare
  v_role text;
  v_rank integer;
  v_min integer;
begin
  select role into v_role from public.project_members
    where project_id = p_project_id and user_id = auth.uid();
  if v_role is null then
    return false;
  end if;
  v_rank := case v_role when 'owner' then 3 when 'admin' then 2 else 1 end;
  v_min := case p_min_role when 'owner' then 3 when 'admin' then 2 else 1 end;
  return v_rank >= v_min;
end;
$$;

-- RLS projects: đọc cho member, sửa cho admin, xóa cho owner.
alter table public.projects enable row level security;
drop policy if exists "Users manage own projects" on public.projects;

drop policy if exists "Members view projects" on public.projects;
create policy "Members view projects" on public.projects
  for select using (public.has_project_role(id, 'member'));

drop policy if exists "Owners insert projects" on public.projects;
create policy "Owners insert projects" on public.projects
  for insert with check (auth.uid() = user_id);

drop policy if exists "Admins update projects" on public.projects;
create policy "Admins update projects" on public.projects
  for update
  using (public.has_project_role(id, 'admin'))
  with check (public.has_project_role(id, 'admin'));

drop policy if exists "Owners delete projects" on public.projects;
create policy "Owners delete projects" on public.projects
  for delete using (public.has_project_role(id, 'owner'));

-- RLS members/invitations: chỉ đọc theo vai trò, ghi qua service_role.
alter table public.project_members enable row level security;
drop policy if exists "Members view project members" on public.project_members;
create policy "Members view project members" on public.project_members
  for select using (public.has_project_role(project_id, 'member'));

alter table public.project_invitations enable row level security;
drop policy if exists "Admins view project invitations" on public.project_invitations;
create policy "Admins view project invitations" on public.project_invitations
  for select using (public.has_project_role(project_id, 'admin'));

-- Nhận lời mời: nguyên tử, chỉ service_role (server action) gọi được.
create or replace function public.accept_project_invitation(
  p_token_hash text,
  p_user_id uuid,
  p_user_email text
)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  v_inv public.project_invitations%rowtype;
begin
  if coalesce(auth.role(), 'anon') <> 'service_role' then
    raise exception 'Forbidden';
  end if;

  select * into v_inv from public.project_invitations
    where token_hash = p_token_hash for update;
  if not found then
    raise exception 'Lời mời không tồn tại';
  end if;
  if v_inv.accepted_at is not null then
    raise exception 'Lời mời đã được chấp nhận';
  end if;
  if v_inv.expires_at <= now() then
    raise exception 'Lời mời đã hết hạn';
  end if;
  if lower(v_inv.email) <> lower(p_user_email) then
    raise exception 'Lời mời này dành cho email khác';
  end if;

  insert into public.project_members (project_id, user_id, role)
    values (v_inv.project_id, p_user_id, v_inv.role)
    on conflict (project_id, user_id)
    do update set role = excluded.role;

  update public.project_invitations
    set accepted_at = now()
    where id = v_inv.id;

  return v_inv.project_id;
end;
$$;
