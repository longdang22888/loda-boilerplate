# loda-boilerplate

SaaS starter kit cá nhân cho app SEO / Marketing / E-commerce / AI Agent — Next.js (App Router) + Supabase + Connector Engine + SePay billing, deploy tự chủ trên Coolify.

## Quickstart

```bash
npm install
cp .env.example .env.local   # điền Supabase URL/keys + ENCRYPTION_KEY (openssl rand -hex 32)
npm run dev
```

1. Tạo Supabase project → chạy `supabase/migrations/0001_initial_schema.sql` trong SQL Editor.
2. Cấu hình Google Sign-in provider trong Supabase Auth.
3. Deploy: `docker build -t loda-boilerplate .` → Coolify (port 3000).

Kiến trúc, quy ước và roadmap 4 chặng xem `AGENTS.md`.
Kinh nghiệm triển khai Connector và checklist provider mới xem [docs/lessons-learned.md](docs/lessons-learned.md).
