import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { appConfig } from "@/config/app";
import { markNotificationRead } from "@/lib/notifications/service";

/** Đánh dấu 1 thông báo đã đọc — ràng buộc user_id nên không chạm được của người khác. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!appConfig.features.notifications) {
    return NextResponse.json({ error: "Module notifications đang tắt" }, { status: 404 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { id } = await params;
  await markNotificationRead(user.id, id);
  return NextResponse.json({ ok: true });
}
