-- 0013_email_logs_invite_kind.sql — mở thêm kind team_invite cho mail mời
-- thành viên (module team-rbac). Giữ nguyên mọi kind cũ.

alter table public.email_logs drop constraint if exists email_logs_kind_check;
alter table public.email_logs
  add constraint email_logs_kind_check
  check (kind in ('receipt', 'renewal_3d', 'plan_expired', 'team_invite'));
