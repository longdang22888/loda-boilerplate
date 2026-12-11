<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# loda-boilerplate — kiến trúc & quy ước

Quy ước cho AI coding agent làm việc trong repo này. Mục tiêu: clone về là phát triển tính năng mới ngay, đúng quy ước mà không cần hỏi lại.

## Stack & kiến trúc đã chốt

- Next.js (App Router, TypeScript, `src/`) + Tailwind CSS v4 + shadcn-style UI (`src/components/ui/`).
- Supabase: Google Sign-in (Auth) + PostgreSQL + RLS + Realtime. Client wrapper: `src/lib/supabase/{client,server,admin}.ts`.
- Mô hình dữ liệu: **User → Project → Connectors** (2 lớp kết nối). Trigger `handle_new_user` tự tạo profile + "My First Project" khi đăng ký.
- Connector Engine **dual-mode**: logic gọi API đối tác viết 1 lần trong `client.ts`, dùng chung cho Dashboard, Cron và AI Agent tools.
- Billing Việt Nam: SePay mặc định (webhook `/api/webhooks/billing`, idempotency theo `gateway_tx_id`, kiểm `transferAmount`). PayOS defer.
- Queue: **không dùng Redis/BullMQ trong v1** — sync trực tiếp trong Route Handler/worker inline; interface mỏng `src/lib/queue/` chờ cắm sau.
- Deploy: Docker multi-stage (`output: 'standalone'`); **VPS thuần = `docker-compose.prod.yml` + `Caddyfile` (Caddy SSL tự động), auto-deploy qua GitHub Actions `.github/workflows/deploy.yml` (secrets: VPS_HOST, VPS_PORT, VPS_USER, VPS_SSH_KEY, VPS_PATH)**. Coolify là phương án thay thế. Supabase Cloud cho Auth/Postgres.

## Cấu trúc thư mục

```
supabase/migrations/0001_initial_schema.sql   # 6 bảng + trigger + RLS
src/app/(marketing)/                          # landing (src/app/page.tsx)
src/app/(auth)/login/                         # Google Sign-in
src/app/(dashboard)/                          # layout: sidebar + Project Switcher
  projects/[projectId]/{overview,connectors,chat,billing}/
src/app/auth/callback/route.ts                # Supabase OAuth callback
src/app/api/connectors/[provider]/            # connect/ + callback/ (Chặng 2+)
src/app/api/webhooks/billing/route.ts         # SePay webhook (Chặng 4)
src/connectors/                               # types.ts, registry.ts, <provider>/{manifest,auth,client,tools}.ts
src/lib/crypto.ts                             # AES-256-GCM encrypt/decrypt (Chặng 2)
src/lib/google-oauth.ts                       # OAuth2 dùng chung GSC/GA4 + auto-refresh
src/lib/queue/                                # interface mỏng, DEFER Redis
```

## Kinh nghiệm triển khai

Các pitfall OAuth, credential, migration, deploy và UI đã được gom ở [docs/lessons-learned.md](docs/lessons-learned.md). Đọc tài liệu này trước khi thêm provider hoặc thay flow OAuth.

## Quy tắc bắt buộc

1. **Credentials**: chỉ lưu đã mã hóa AES-256-GCM (`iv:tag:ciphertext`, key `ENCRYPTION_KEY`); giải mã và gọi API đối tác **chỉ ở Server Actions / Route Handlers**; không bao giờ query `encrypted_credentials` từ Client Component; không echo token/key ra URL, log hay response; lưu lại phải test connection server-side trước.
2. **RLS**: không tắt RLS; thêm bảng mới phải có policy `auth.uid()`; truy cập vượt RLS chỉ qua `admin.ts` (service role) trong server code.
3. **Connector mới**: nhân bản theo pattern `manifest|auth|client|tools`; đăng ký trong `registry.ts`; tool AI gắn cờ `access: 'read' | 'write'` — `write` bắt buộc Confirmation UI, `read` chạy tự động.
4. **Secrets**: không commit `.env*`; `.env.example` chỉ placeholder; tạo key bằng `openssl rand -hex 32`.
5. **Server Component ưu tiên**; dùng `client.ts` (browser) chỉ khi cần tương tác.
6. Migration mới đặt `supabase/migrations/NNNN_<tên>.sql`, không sửa migration đã chạy.
