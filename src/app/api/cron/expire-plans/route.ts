import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { captureError, logger } from "@/lib/logger";
import { sendTransactionalEmail } from "@/lib/email/client";
import {
  planExpiredEmail,
  renewalReminderEmail,
} from "@/lib/email/templates";

function timingSafeEqualText(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function assertCronAuth(request: Request): void {
  const configured = process.env.CRON_SECRET;
  if (!configured) {
    throw new Error("Chưa cấu hình CRON_SECRET");
  }
  const header = request.headers.get("authorization") ?? "";
  if (!timingSafeEqualText(header, `Bearer ${configured}`)) {
    const err = new Error("Sai CRON_SECRET") as Error & { status?: number };
    err.status = 401;
    throw err;
  }
}

/**
 * Cron billing hằng ngày (gọi qua GitHub Actions hoặc cron VPS):
 * 1. Dọn đơn pending quá 24h → expired.
 * 2. Hạ gói hết hạn về free (giữ credit) + mail planExpiredEmail.
 * 3. Mail nhắc gia hạn khi còn ≤ 3 ngày (VietQR không tự trừ tiền).
 * Mọi bước idempotent — unique (kind, ref_key) chống spam khi chạy lặp.
 */
async function runCron(): Promise<NextResponse> {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const in3dIso = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();

  // 1. Đơn pending quá 24h → expired.
  const { data: staleOrders } = await admin
    .from("billing_orders")
    .select("id")
    .eq("status", "pending")
    .lt("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
  const staleIds = (staleOrders ?? []).map((o) => o.id as string);
  if (staleIds.length > 0) {
    await admin
      .from("billing_orders")
      .update({ status: "expired" })
      .in("id", staleIds);
  }

  // 2. Hạ gói hết hạn về free (giữ nguyên credits_balance) + báo mail.
  const { data: expiredProfiles } = await admin
    .from("profiles")
    .select("id, email, plan_expires_at")
    .neq("plan", "free")
    .lte("plan_expires_at", nowIso);
  let downgradedUsers = 0;
  for (const p of expiredProfiles ?? []) {
    const userId = p.id as string;
    const expiresIso = p.plan_expires_at as string;
    await admin
      .from("profiles")
      .update({ plan: "free", plan_expires_at: null })
      .eq("id", userId);
    downgradedUsers++;
    const to = p.email as string | null;
    if (to) {
      await sendTransactionalEmail({
        userId,
        to,
        kind: "plan_expired",
        refKey: `${userId}:${expiresIso}`,
        template: planExpiredEmail({}),
      });
    }
  }

  // 3. Nhắc gia hạn khi còn ≤ 3 ngày.
  const { data: expiringProfiles } = await admin
    .from("profiles")
    .select("id, email, plan, plan_expires_at")
    .neq("plan", "free")
    .gt("plan_expires_at", nowIso)
    .lte("plan_expires_at", in3dIso);
  let remindersSent = 0;
  for (const p of expiringProfiles ?? []) {
    const to = p.email as string | null;
    if (!to) continue;
    const userId = p.id as string;
    const result = await sendTransactionalEmail({
      userId,
      to,
      kind: "renewal_3d",
      refKey: `${userId}:${p.plan_expires_at as string}`,
      template: renewalReminderEmail({
        planName: p.plan as string,
        expiresAt: p.plan_expires_at as string,
      }),
    });
    if (result.ok) remindersSent++;
  }

  return NextResponse.json({
    ok: true,
    expiredOrders: staleIds.length,
    downgradedUsers,
    remindersSent,
  });
}

async function guarded(request: Request): Promise<NextResponse> {
  try {
    assertCronAuth(request);
  } catch (err) {
    const status =
      err instanceof Error && (err as Error & { status?: number }).status === 401
        ? 401
        : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Không ủy quyền" },
      { status }
    );
  }
  try {
    logger.info("billing.cron.start");
    const res = await runCron();
    const summary = (await res.json()) as Record<string, unknown>;
    logger.info("billing.cron.done", summary);
    return NextResponse.json(summary);
  } catch (err) {
    captureError(err, { route: "cron/expire-plans" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cron thất bại" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return guarded(request);
}

export async function POST(request: Request) {
  return guarded(request);
}
