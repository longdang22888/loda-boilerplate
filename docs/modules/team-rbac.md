# team-rbac (optional)

Mời thành viên vào project, phân quyền owner/admin/member.
Tương thích ngược: project cũ tự có owner (backfill + trigger).

- Migration: `supabase/migrations/0012_team_rbac.sql`
  (+ `0013` nới kind mail `team_invite`)
- Flag: `appConfig.features.teamRbac` (tab Members + `/invite/*`)
- Luồng: admin mời → token 1 lần qua email → RPC
  `accept_project_invitation` kiểm tra email + hạn
- Không dùng (single-owner): xóa `src/lib/rbac.ts`,
  `src/app/actions/members.ts`,
  `src/app/(dashboard)/projects/[projectId]/members/`,
  `src/app/invite/`
