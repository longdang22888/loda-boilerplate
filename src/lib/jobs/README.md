# background-jobs (optional)

Việc nền phi lĩnh vực: enqueue → chạy in-process v1 (chưa cần Redis),
tiến trình realtime qua Supabase. Muốn BullMQ sau này: cài thêm 1
`RedisDispatcher implements JobDispatcher`, không sửa handler/UI.

- Migration: `supabase/migrations/0009_background_jobs.sql`
- Flag: `appConfig.features.jobs` (tắt → API jobs trả 404)
- Đăng ký job mới: thêm 1 `JobHandler` vào `src/lib/jobs/registry.ts`
- Không dùng: xóa `src/lib/jobs/`, `src/app/api/jobs/`, `src/components/jobs/`
