import { createAdminClient } from "@/lib/supabase/admin";
import { appConfig } from "@/config/app";
import { logger } from "@/lib/logger";
import type {
  CreateNotificationInput,
  NotificationRecord,
} from "./types";

/**
 * Chuông in-app — SERVER ONLY. Chặn `href` lạ (XSS/open redirect),
 * chống trùng theo dedupe_key, không bao giờ throw để không gãy
 * webhook/cron/job gọi nó.
 */

/** Chỉ nhận path nội bộ — chặn tuyệt đối `https:`, `//`, `javascript:`. */
export function sanitizeInternalHref(href?: string): string | null {
  if (!href) return null;
  const h = href.trim();
  if (h.startsWith("/") && !h.startsWith("//") && !/[\\\s]/.test(h)) {
    return h;
  }
  return null;
}

export async function createNotification(
  input: CreateNotificationInput
): Promise<{ ok: boolean; skipped?: boolean; id?: string }> {
  try {
    if (!appConfig.features.notifications) {
      return { ok: false, skipped: true };
    }
    if (!input.userId || !input.title?.trim()) {
      logger.warn("notifications.skipped", { reason: "thiếu userId/title" });
      return { ok: false, skipped: true };
    }

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("notifications")
      .insert({
        user_id: input.userId,
        type: input.type ?? "info",
        title: input.title.trim().slice(0, 200),
        body: input.body?.trim().slice(0, 2000) ?? null,
        href: sanitizeInternalHref(input.href),
        dedupe_key: input.dedupeKey?.trim() || null,
      })
      .select("id")
      .single();
    if (error) {
      // 23505 = trùng dedupe_key → coi như đã gửi, không spam.
      if (error.code === "23505") return { ok: false, skipped: true };
      throw new Error(error.message);
    }
    return { ok: true, id: data.id as string };
  } catch (err) {
    logger.warn("notifications.failed", {
      reason: err instanceof Error ? err.message : "Lỗi không rõ",
    });
    return { ok: false, skipped: true };
  }
}

export async function listUserNotifications(
  userId: string,
  limit = 20
): Promise<{ items: NotificationRecord[]; unreadCount: number }> {
  const admin = createAdminClient();
  const [{ data: items }, { count }] = await Promise.all([
    admin
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit),
    admin
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("read_at", null),
  ]);
  return {
    items: ((items ?? []) as unknown as NotificationRecord[]).slice(0, limit),
    unreadCount: count ?? 0,
  };
}

export async function markNotificationRead(
  userId: string,
  id: string
): Promise<void> {
  const { error } = await createAdminClient()
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) throw new Error(error.message);
}

export async function markAllNotificationsRead(
  userId: string
): Promise<void> {
  const { error } = await createAdminClient()
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) throw new Error(error.message);
}
