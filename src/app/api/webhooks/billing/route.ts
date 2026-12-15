import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PACKAGES, isPurchasablePackage } from "@/lib/billing/plans";
import { getBillingGateway } from "@/lib/billing/gateway";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { captureError, logger } from "@/lib/logger";
import { sendTransactionalEmail } from "@/lib/email/client";
import { paymentReceiptEmail } from "@/lib/email/templates";

/**
 * Webhook thanh toán — idempotent, xác thực theo từng cổng trong
 * BillingGateway. Chỉ gọi RPC apply_billing_order khi parse ra payment
 * hợp lệ và đủ tiền. Trả 200 cho mọi từ chối nghiệp vụ để cổng
 * không retry vô ích; 500 chỉ khi lỗi DB thật.
 */
export async function POST(request: Request) {
  // Chặn flood bất thường: 60 req / phút / IP (webhook thật thưa hơn nhiều).
  const flood = checkRateLimit(`webhook-billing:${getClientIp(request)}`, {
    limit: 60,
    windowMs: 60 * 1000,
  });
  if (!flood.ok) {
    logger.warn("billing.webhook.rate_limited", { ip: getClientIp(request) });
    return rateLimitResponse(flood.resetAt);
  }

  let gateway;
  try {
    gateway = getBillingGateway();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cổng thanh toán lỗi" },
      { status: 500 }
    );
  }

  try {
    gateway.assertAuthorized(request);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Không ủy quyền";
    const status = msg.includes("Chưa cấu hình") ? 500 : 401;
    return NextResponse.json({ error: msg }, { status });
  }

  const body = await request.json().catch(() => null);
  const parsed = gateway.parseWebhookBody(body);
  if (parsed.type === "ignore") {
    logger.warn("billing.webhook.ignored", { reason: parsed.reason });
    return NextResponse.json({ ok: false, ignored: parsed.reason });
  }

  const admin = createAdminClient();
  const { data: order, error: orderError } = await admin
    .from("billing_orders")
    .select("id, user_id, package_id, amount_vnd, status")
    .eq("order_code", parsed.orderCode)
    .single();
  if (orderError || !order) {
    return NextResponse.json({ ok: false, ignored: "đơn không tồn tại" });
  }
  if (order.status === "paid") {
    return NextResponse.json({ ok: true, deduped: true });
  }
  if (order.status !== "pending") {
    return NextResponse.json({ ok: false, ignored: "đơn không pending" });
  }
  if (parsed.amount < (order.amount_vnd as number)) {
    return NextResponse.json({ ok: false, ignored: "số tiền chưa đủ" });
  }

  if (!isPurchasablePackage(order.package_id as string)) {
    return NextResponse.json({ ok: false, ignored: "gói không còn bán" });
  }
  const pkg = PACKAGES[order.package_id as keyof typeof PACKAGES];

  const { data, error } = await admin.rpc("apply_billing_order", {
    p_order_code: parsed.orderCode,
    p_gateway_tx_id: parsed.gatewayTxId,
    p_plan: pkg.plan,
    p_credits: pkg.credits,
    p_duration_days: pkg.durationDays,
    p_payload: parsed.raw as unknown as Record<string, unknown>,
  });
  if (error) {
    captureError(new Error(error.message), {
      route: "webhooks/billing",
      orderCode: parsed.orderCode,
    });
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  logger.info("billing.webhook.applied", {
    orderCode: parsed.orderCode,
    userId: order.user_id,
  });
  const applied = (data ?? {}) as {
    deduped?: boolean;
    plan?: string;
    balance_after?: number;
  };

  // Biên lai: chỉ gửi khi chốt đơn mới (không dedup). Lỗi mail không bao giờ
  // được trả 500 cho SePay vì đơn đã paid trong DB — client tự no-op + log.
  if (!applied.deduped) {
    try {
      const { data: profile } = await admin
        .from("profiles")
        .select("email, plan, plan_expires_at")
        .eq("id", order.user_id as string)
        .single();
      const to = (profile?.email as string | undefined) ?? null;
      if (to) {
        await sendTransactionalEmail({
          userId: order.user_id as string,
          to,
          kind: "receipt",
          refKey: parsed.orderCode,
          template: paymentReceiptEmail({
            orderCode: parsed.orderCode,
            packageName: pkg.name,
            amountVnd: order.amount_vnd as number,
            plan: (profile?.plan as string | undefined) ?? pkg.plan ?? "free",
            expiresAt: (profile?.plan_expires_at as string | null | undefined) ?? null,
            balanceAfter: applied.balance_after ?? null,
          }),
        });
      }
    } catch {
      // Đã log vào email_logs bên trong client — bỏ qua để trả 200.
    }
  }

  return NextResponse.json({ ok: true, result: data });
}
