import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PACKAGES, isPurchasablePackage } from "@/lib/billing/plans";

const ORDER_CODE_RE = /LODA[A-HJ-KM-NP-Z2-9]{6,8}/;

function unauthorized(): NextResponse {
  return NextResponse.json({ error: "Sai API key" }, { status: 401 });
}

/**
 * Webhook SePay — idempotent, xác thực theo header chuẩn của SePay:
 *   Authorization: Apikey <SEPAY_API_KEY>
 * Chỉ xử lý tiền VÀO (transferType === "in"), tách order_code từ nội dung
 * chuyển khoản, kiểm tra đủ tiền rồi gọi RPC apply_billing_order (nguyên tử).
 * Trả 200 cho mọi từ chối nghiệp vụ để SePay không retry vô ích.
 */
export async function POST(request: Request) {
  const configured = process.env.SEPAY_API_KEY;
  if (!configured) {
    return NextResponse.json({ error: "Chưa cấu hình SEPAY_API_KEY" }, { status: 500 });
  }
  const header = request.headers.get("authorization") ?? "";
  const expected = `Apikey ${configured}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return unauthorized();
  }

  const body = (await request.json().catch(() => null)) as {
    transferType?: string;
    transferAmount?: number | string;
    content?: string;
    description?: string;
    referenceCode?: string;
    id?: number | string;
  } | null;
  if (!body) return NextResponse.json({ ok: false, ignored: "payload rỗng" });

  if (body.transferType !== "in") {
    return NextResponse.json({ ok: false, ignored: "không phải tiền vào" });
  }

  const text = `${body.content ?? ""} ${body.description ?? ""}`.toUpperCase();
  const match = text.match(ORDER_CODE_RE);
  if (!match) {
    return NextResponse.json({ ok: false, ignored: "không thấy order_code" });
  }
  const orderCode = match[0];
  const gatewayTxId = String(body.referenceCode ?? body.id ?? "");
  if (!gatewayTxId) {
    return NextResponse.json({ ok: false, ignored: "thiếu mã giao dịch" });
  }

  const admin = createAdminClient();
  const { data: order, error: orderError } = await admin
    .from("billing_orders")
    .select("id, user_id, package_id, amount_vnd, status")
    .eq("order_code", orderCode)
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

  const paid = Number(body.transferAmount ?? 0);
  if (!Number.isFinite(paid) || paid < (order.amount_vnd as number)) {
    return NextResponse.json({ ok: false, ignored: "số tiền chưa đủ" });
  }

  if (!isPurchasablePackage(order.package_id as string)) {
    return NextResponse.json({ ok: false, ignored: "gói không còn bán" });
  }
  const pkg = PACKAGES[order.package_id as keyof typeof PACKAGES];

  const { data, error } = await admin.rpc("apply_billing_order", {
    p_order_code: orderCode,
    p_gateway_tx_id: gatewayTxId,
    p_plan: pkg.plan,
    p_credits: pkg.credits,
    p_duration_days: pkg.durationDays,
    p_payload: body as unknown as Record<string, unknown>,
  });
  if (error) {
    // Lỗi DB thật (không phải nghiệp vụ) → 500 để SePay retry.
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, result: data });
}
