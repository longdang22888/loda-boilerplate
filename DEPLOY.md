# DEPLOY — 4 phương án cho loda-boilerplate

Chọn theo quy mô: VPS thuần (rẻ nhất, tự chủ 100%) · Coolify (UI trên VPS) · Vercel (push là lên) · Railway/Render (PaaS, không quản Linux).

| Phương án | File cấu hình | Lưu ý chính |
| --- | --- | --- |
| 1. VPS thuần | `docker-compose.prod.yml` + `Caddyfile` + GitHub Actions | Chạy app + Caddy; không có Redis (defer) |
| 2. Coolify | `docker-compose.coolify.yml` | Coolify tự lo SSL/Traefik; redis gắn sẵn (dùng từ Chặng 3) |
| 3. Vercel | `vercel.json` (region `sin1`, maxDuration cho AI/chat) | Không chạy BullMQ worker dài hạn — Vercel Cron hoặc Upstash nếu cần |
| 4. Railway / Render | `railway.toml` | PaaS build từ `Dockerfile`, healthcheck `/api/health` |

## 1. VPS thuần (Docker Compose + Caddy)

```bash
# Trên VPS: DNS A record trỏ domain về IP → rồi:
git clone https://github.com/longdang22888/loda-boilerplate.git && cd loda-boilerplate
cp .env.production.example .env.production   # điền giá trị thật (kèm APP_DOMAIN)
ufw allow 22,80,443/tcp                       # không mở 3000/6379 ra ngoài
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

RAM < 2GB: tạo 2GB swap trước khi build đầu tiên — `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`.

Auto-deploy: thêm GitHub secrets `VPS_HOST`, `VPS_PORT`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_PATH` — mỗi push lên `main` workflow sẽ SSH vào VPS pull + rebuild. Chưa có secrets thì job tự skip (không đỏ).

## 2. Coolify

New Resource → **Docker Compose** → trỏ tới `docker-compose.coolify.yml` → khai báo biến môi trường (tích **Available at Buildtime** cho 3 biến `NEXT_PUBLIC_*`) → gắn domain HTTPS cho service `app` cổng `3000`. Coolify tự quản SSL/Traefik — không cần Caddy.

## 3. Vercel

Import repo trên Vercel → điền biến môi trường từ `.env.example` → Deploy. `vercel.json` đã đặt region `sin1` (gần VN) và tăng `maxDuration` cho `/api/chat` + connectors (các route này có từ Chặng 2–3). Khi dùng Vercel: bỏ Redis/BullMQ; tác vụ định kỳ dùng Vercel Cron hoặc Upstash QStash.

## 4. Railway / Render

Railway: New Project → Deploy from GitHub Repo (tự nhận `railway.toml`) → điền biến môi trường → Generate Domain. Muốn dùng worker: Add Service **Redis** và đặt `REDIS_URL`.

## Bắt buộc với MỌI phương án sau khi có domain HTTPS

1. **Supabase Dashboard → Authentication → URL Configuration:**
   - Site URL: `https://app.yourdomain.com`
   - Redirect URLs: thêm `https://app.yourdomain.com/auth/callback`
2. **Biến môi trường:** `NEXT_PUBLIC_APP_URL=https://app.yourdomain.com` khớp chính xác domain thật (không có `/` ở cuối).
3. Không commit secret — các file `.env*` thực tế chỉ tồn tại trên máy/VPS.
