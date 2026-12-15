import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PACKAGES, isPurchasablePackage } from "@/lib/billing/plans";
import { buildOrderCode } from "@/lib/billing/order-code";
import { getBillingGateway } from "@/lib/billing/gateway";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

/**
 * Tạo đơn pending + trả link VietQR qua BillingGateway (`BILLING_PROVIDER`).
 * Body: { package_id: "pro" | "agency" | "credits_500" }
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  // Chống spam tạo đơn pending: 10 req / 10 phút / user.
  const rl = checkRateLimit(`billing-orders:${user.id}`, {
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (!rl.ok) {
    logger.warn("billing.orders.rate_limited", { userId: user.id });
    return rateLimitResponse(rl.resetAt);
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

  const body = (await request.json().catch(() => null)) as {
    package_id?: string;
  } | null;
  if (!body?.package_id || !isPurchasablePackage(body.package_id)) {
    return NextResponse.json({ error: "Gói không hợp lệ" }, { status: 400 });
  }
  const pkg = PACKAGES[body.package_id];

  // Fail-fast khi thiếu cấu hình cổng thanh toán, trước khi ghi đơn.
  let preview: { qrUrl: string };
  try {
    preview = gateway.createCheckout({ orderCode: "PREVIEW", amountVnd: pkg.priceVnd });
    void preview;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cổng thanh toán lỗi" },
      { status: 500 }
    );
  }

  const admin = createAdminClient();
  for (let attempt = 0; attempt < 2; attempt++) {
    const orderCode = buildOrderCode();
    const { data, error } = await admin
      .from("billing_orders")
      .insert({
        user_id: user.id,
        order_code: orderCode,
        package_id: pkg.id,
        amount_vnd: pkg.priceVnd,
        gateway: gateway.id,
        status: "pending",
      })
      .select("order_code, amount_vnd")
      .single();
    if (!error && data) {
      const checkout = gateway.createCheckout({
        orderCode: data.order_code as string,
        amountVnd: data.amount_vnd as number,
      });
      logger.info("billing.orders.created", {
        userId: user.id,
        orderCode: data.order_code,
        packageId: pkg.id,
      });
      return NextResponse.json({
        order_code: data.order_code,
        amount_vnd: data.amount_vnd,
        package_name: pkg.name,
        qr_url: checkout.qrUrl,
        account_name: checkout.accountName,
      });
    }
    // Trùng order_code (xác suất ~0) → thử lại 1 lần; lỗi khác trả luôn.
    if (error?.code !== "23505" || attempt === 1) {
      return NextResponse.json(
        { error: error?.message ?? "Tạo đơn thất bại" },
        { status: 500 }
      );
    }
  }
  return NextResponse.json({ error: "Tạo đơn thất bại" }, { status: 500 });
}
