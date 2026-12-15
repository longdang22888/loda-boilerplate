/** Thông báo in-app realtime — SERVER ghi, user chỉ đọc của mình. */

export type NotificationType = "info" | "success" | "warning" | "error";

export type NotificationRecord = {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  href: string | null;
  dedupe_key: string | null;
  read_at: string | null;
  created_at: string;
};

export type CreateNotificationInput = {
  userId: string;
  type?: NotificationType;
  title: string;
  body?: string;
  href?: string;
  dedupeKey?: string;
};
