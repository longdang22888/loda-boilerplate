# SaaS Boilerplate (domain-agnostic)

Khung SaaS thu phí tối giản, phi lĩnh vực: Next.js (App Router) + Supabase (Auth/Postgres/RLS/Realtime) + Billing VietQR + Cron + Email + Admin, deploy tự chủ bằng Docker. Clone về, sửa `src/config/app.ts` + `.env` + `src/lib/billing/plans.ts` là thành SaaS mới ở bất kỳ ngành nào.

## Quickstart

```bash
npm install
cp .env.example .env.local   # điền Supabase URL/keys + ENCRYPTION_KEY (openssl rand -hex 32)
npm run dev
```

1. Tạo Supabase project → chạy lần lượt `supabase/migrations/0001` → `0013` trong SQL Editor.
2. Bật Auth providers cần dùng (Google và/hoặc Email) + thêm `${APP_URL}/auth/callback` vào Redirect URLs.
3. Điền env production, thêm secrets `CRON_SECRET`/`APP_URL` cho GitHub Actions, test 1 giao dịch VietQR thật.

Deploy: `docker build -t app .` → Coolify hoặc `docker-compose.prod.yml` + Caddy (xem `DEPLOY.md`).

## Bản đồ module

**Core (luôn giữ):** Auth, Projects, Security (AES-256-GCM, SSRF guard, ownership), Billing (ledger nguyên tử + `BillingGateway`), Email (Resend, chống spam), Cron, Legal, Admin, Rate limiting + Structured logger.

**Optional (bật/tắt qua `appConfig.features`):**

| Module | Flag | Xóa khi không dùng |
| --- | --- | --- |
| background-jobs | `jobs` | `src/lib/jobs/`, `src/app/api/jobs/`, `src/components/jobs/` |
| connectors | `connectors` | 5 đường dẫn trong `src/connectors/README.md` (mẫu ở `examples/`) |
| ai-providers | `aiProviders` | `src/lib/ai/`, `src/app/actions/ai-keys.ts`, `settings/ai/`, `src/components/ai/` |
| storage-files | `storage` | `src/lib/files/`, `src/app/api/files/`, `src/components/files/` |
| team-rbac | `teamRbac` | `src/lib/rbac.ts`, `src/app/actions/members.ts`, `projects/[projectId]/members/`, `src/app/invite/` |
| notifications | `notifications` | `src/lib/notifications/`, `src/app/api/notifications/`, `src/components/notifications/` |

Chi tiết kiến trúc và quy ước cho AI agent xem `AGENTS.md`.
