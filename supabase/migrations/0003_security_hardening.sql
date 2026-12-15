-- 0003_security_hardening.sql — vá lỗ hổng billing/IDOR trước khi mở bán.
-- 1. Chặn user tự sửa plan/credits_balance/plan_expires_at qua RLS anon key.
--    Chỉ service_role (backend billing webhook/admin) được đổi 3 cột này.
-- 2. Siết RLS project_connections: project_id VÀ provider_account_id đều thuộc auth.uid().

-- 1. Trigger khóa cột billing trên profiles
create or replace function public.prevent_billing_column_update()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if coalesce(auth.role(), 'authenticated') <> 'service_role' then
    if new.plan is distinct from old.plan
      or new.credits_balance is distinct from old.credits_balance
      or new.plan_expires_at is distinct from old.plan_expires_at then
      raise exception 'Không được phép thay đổi plan/credits';
    end if;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_no_billing_self_update on public.profiles;
create trigger trg_profiles_no_billing_self_update
  before update on public.profiles
  for each row execute function public.prevent_billing_column_update();

-- 2. Siết RLS project_connections theo cả 2 lớp (project + account)
drop policy if exists "Users manage connections of own projects" on public.project_connections;
create policy "Users manage connections of own projects" on public.project_connections
  for all
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_connections.project_id and p.user_id = auth.uid()
    )
    and exists (
      select 1 from public.provider_accounts a
      where a.id = project_connections.provider_account_id and a.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.projects p
      where p.id = project_connections.project_id and p.user_id = auth.uid()
    )
    and exists (
      select 1 from public.provider_accounts a
      where a.id = project_connections.provider_account_id and a.user_id = auth.uid()
    )
  );
