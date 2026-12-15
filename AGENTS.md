<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Boilerplate SaaS — bản đồ Module cho coding agent

Clone về là phát triển tính năng mới ngay, đúng quy ước mà không cần hỏi lại.
Khung này phi lĩnh vực: mọi chữ brand/gói/menu đọc từ `src/config/app.ts`,
`src/lib/billing/plans.ts` và `.env` — không hardcode ngành nào trong Core.

## Stack đã chốt

- Next.js (App Router, TypeScript, `src/`) + Tailwind CSS v4 + shadcn-style UI (`src/components/ui/`).
- Supabase: Auth + PostgreSQL + RLS + Realtime. Wrapper: `src/lib/supabase/{client,server,admin}.ts`.
- Deploy: Docker multi-stage (`output: 'standalone'`); VPS thuần = `docker-compose.prod.yml` + `Caddyfile`, auto-deploy qua `.github/workflows/deploy.yml`. Supabase Cloud cho Auth/Postgres.

## Core (luôn giữ)

| Module | Vai trò | Điểm nối chính |
| --- | --- | --- |
| Auth | Google + Email/Password, `/auth/callback`, `/settings` (hồ sơ, đổi pass, sổ credit) | `src/lib/supabase/`, `src/app/(auth)/`, `src/app/actions/profile.ts` |
| Projects | Mô hình User → Project, RLS theo thành viên | `src/app/actions/projects.ts`, `src/app/(dashboard)/projects/` |
| Security | AES-256-GCM (`src/lib/crypto.ts`), SSRF guard (`src/lib/ssrf.ts`, redirect manual + validate từng hop), ownership check (`src/lib/authz.ts`, `src/lib/rbac.ts`) | Mọi Server Action/Route Handler |
| Billing | Gói + ledger nguyên tử (`apply_billing_order`, `spend_credits`, `grant_credits`), `BillingGateway` (SePay; PayOS/Stripe thêm class mới), webhook idempotent + biên lai | `src/lib/billing/`, `src/app/api/billing/`, `src/app/api/webhooks/billing/`, `/billing` |
| Email | Resend REST (không SDK), chống spam theo unique `(kind, ref_key)`, no-op khi thiếu key | `src/lib/email/`, `supabase/migrations/0007*` |
| Cron | Hết hạn gói + nhắc gia hạn + dọn job kẹt (`reapStaleJobs`), auth Bearer `CRON_SECRET` | `src/app/api/cron/`, `.github/workflows/cron-billing.yml` |
| Legal | `/terms`, `/privacy`, `/refund` + `robots.ts`/`sitemap.ts`, brand từ `appConfig` | `src/app/(legal)/` |
| Admin | Duyệt đơn tay qua đúng RPC, cộng credit ghi sổ, chặn theo `ADMIN_EMAILS`, non-admin `notFound()` | `src/app/actions/admin.ts`, `src/app/(dashboard)/admin/` |
| Rate limit + Logger | Memory store (thay Redis không sửa route), JSON 1 dòng + redact secret, `captureError` là điểm nối Sentry sau này | `src/lib/rate-limit.ts`, `src/lib/logger.ts` |

## Optional Modules (pick-and-choose qua `appConfig.features`)

| Flag | Thư mục | Migration | Gỡ bỏ |
| --- | --- | --- | --- |
| `jobs` | `src/lib/jobs/`, `src/app/api/jobs/`, `src/components/jobs/` | `0009` | Xóa 3 thư mục trên |
| `connectors` | `src/connectors/` (lõi) + adapters của dự án | dùng chung bảng accounts/connections (`0005` đã nới CHECK) | Đặt flag `false` + xóa 5 đường dẫn trong `src/connectors/README.md` (mẫu giữ ở `examples/connectors/`) |
| `aiProviders` | `src/lib/ai/`, `src/app/actions/ai-keys.ts`, `src/app/(dashboard)/settings/ai/`, `src/components/ai/` | `0010` | Xóa 4 đường dẫn trên |
| `storage` | `src/lib/files/`, `src/app/api/files/`, `src/components/files/` | `0011` (+ tạo private bucket trùng `STORAGE_BUCKET`) | Xóa 3 thư mục trên |
| `teamRbac` | `src/lib/rbac.ts`, `src/app/actions/members.ts`, `src/app/(dashboard)/projects/[projectId]/members/`, `src/app/invite/` | `0012` (+ `0013` nới kind mail) | Xóa 4 đường dẫn trên |
| `notifications` | `src/lib/notifications/`, `src/app/api/notifications/`, `src/components/notifications/` (+ dòng `<NotificationBell />` trong dashboard layout) | `0014` | Xóa 3 thư mục + dòng bell |

## Migrations (`supabase/migrations/`, chạy lần lượt trên SQL Editor)

- `0001` schema lõi (profiles, projects, provider_accounts, project_connections, billing_orders, agent_runs) · `0002` unique upsert accounts · `0003` khóa cột billing + siết RLS connections · `0004` ledger + RPC billing · `0005` nới CHECK provider/plan/gateway · `0006` realtime billing · `0007` email_logs · `0008` RPC grant_credits · `0009` background_jobs · `0010` user_ai_keys · `0011` stored_files · `0012` team-rbac · `0013` nới kind mail invite · `0014` notifications.

## Quy tắc bắt buộc

1. **Secrets**: chỉ lưu đã mã hóa AES-256-GCM; giải mã và gọi API đối tác **chỉ ở Server Actions / Route Handlers**; không bao giờ query cột mã hóa từ Client Component; không echo token/key ra URL, log hay response; lưu lại phải test connection server-side trước. Không commit `.env*`.
2. **RLS**: không tắt RLS; bảng mới phải có policy `auth.uid()`; vượt RLS chỉ qua `admin.ts` (service role) trong server code.
3. **Module mới**: tự khép kín 1 thư mục, không để Core import ngược (trừ 1 điểm nối qua `appConfig.features`); kèm `README.md` 10 dòng (env, SQL, 2–3 đường dẫn xóa khi không dùng); không chứa dữ liệu ngành cụ thể.
4. **Server Component ưu tiên**; Client Component chỉ khi cần tương tác.
5. **Tiền/billing**: mọi cộng/trừ credit qua RPC nguyên tử (`apply_billing_order`, `spend_credits`, `grant_credits`); hoàn tiền chỉ 1 điểm duy nhất khi lỗi hạ tầng (mạng/5xx), không hoàn ở 4xx.
