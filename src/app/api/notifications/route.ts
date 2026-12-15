import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { appConfig } from "@/config/app";
import {
  listUserNotifications,
  markAllNotificationsRead,
} from "@/lib/notifications/service";

function disabled() {
  return NextResponse.json({ error: "Module notifications đang tắt" }, { status: 404 });
}

/** 20 thông báo gần nhất + số chưa đọc của chính user. */
export async function GET() {
  if (!appConfig.features.notifications) return disabled();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { items, unreadCount } = await listUserNotifications(user.id);
  return NextResponse.json({ items, unreadCount });
}

/** Đánh dấu đã đọc tất cả của chính user. */
export async function PATCH() {
  if (!appConfig.features.notifications) return disabled();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  await markAllNotificationsRead(user.id);
  return NextResponse.json({ ok: true });
}
