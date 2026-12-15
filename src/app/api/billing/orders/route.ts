import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PACKAGES, isPurchasablePackage } from "@/lib/billing/plans";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateOrderCode(): string {
  const bytes = crypto.randomBytes(7);
  let suffix = "";
  for (const b of bytes) suffix += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return `LODA${suffix}`;
}

function sepayQrUrl(orderCode: string, amountVnd: number): string | null {
  const bank = process.env.SEPAY_BANK_CODE;
  const acc = process.env.SEPAY_ACCOUNT_NUMBER;
  if (!bank || !acc) return null;
  const params = new URLSearchParams({
    acc,
    bank,
    amount: String(amountVnd),
    des: orderCode,
  });
  return `https://qr.sepay.vn/img?${params.toString()}`;
}

/**
 * Tạo đơn pending + trả link VietQR SePay.
 * Body: { package_id: "pro" | "agency" | "credits_500" }
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    package_id?: string;
  } | null;
  if (!body?.package_id || !isPurchasablePackage(body.package_id)) {
    return NextResponse.json({ error: "Gói không hợp lệ" }, { status: 400 });
  }
  const pkg = PACKAGES[body.package_id];

  const qrPreview = sepayQrUrl("LODAXXXX", pkg.priceVnd);
  if (!qrPreview) {
    return NextResponse.json(
      { error: "Chưa cấu hình SEPAY_BANK_CODE / SEPAY_ACCOUNT_NUMBER" },
      { status: 500 }
    );
  }

  const admin = createAdminClient();
  for (let attempt = 0; attempt < 2; attempt++) {
    const orderCode = generateOrderCode();
    const { data, error } = await admin
      .from("billing_orders")
      .insert({
        user_id: user.id,
        order_code: orderCode,
        package_id: pkg.id,
        amount_vnd: pkg.priceVnd,
        gateway: "sepay",
        status: "pending",
      })
      .select("order_code, amount_vnd")
      .single();
    if (!error && data) {
      return NextResponse.json({
        order_code: data.order_code,
        amount_vnd: data.amount_vnd,
        package_name: pkg.name,
        qr_url: sepayQrUrl(data.order_code as string, data.amount_vnd as number),
        account_name: process.env.SEPAY_ACCOUNT_NAME ?? null,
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
