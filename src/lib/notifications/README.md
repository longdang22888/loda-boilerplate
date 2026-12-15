# notifications (optional)

Chuông in-app realtime: server bắn qua `createNotification(...)`,
client nhận `INSERT` ngay không cần F5.

- Migration: `supabase/migrations/0014_notifications.sql`
- Flag: `appConfig.features.notifications`
- Gọi: `createNotification({ userId, title, body?, href?, dedupeKey? })`
  (`href` lạ tự thành `null`; trùng `dedupeKey` không tạo dòng mới;
  không bao giờ throw)
- Không dùng: xóa `src/lib/notifications/`,
  `src/app/api/notifications/`, `src/components/notifications/`,
  và dòng `<NotificationBell />` trong `dashboard/layout.tsx`
