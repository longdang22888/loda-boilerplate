"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { PACKAGES, isPurchasablePackage } from "@/lib/billing/plans";
import { requireAdmin } from "@/lib/admin-auth";
import { sendTransactionalEmail } from "@/lib/email/client";
import { paymentReceiptEmail } from "@/lib/email/templates";

export type AdminActionResult = {
  error: string | null;
  data: Record<string, unknown> | null;
};

/**
 * Duyệt tay đơn pending (khách chuyển khoản sai nội dung/số tiền đã xử lý
 * đối soát thủ công). Tái dùng đúng RPC apply_billing_order — không sửa chay
 * profiles — rồi gửi biên lai như luồng webhook.
 */
export async function approveOrderManuallyAction(
  formData: FormData
): Promise<AdminActionResult> {
  try {
    const { user: adminUser } = await requireAdmin();
    const orderCode = String(formData.get("orderCode") ?? "").trim();
    const note = String(formData.get("note") ?? "").trim();
    if (!orderCode) return { error: "Thiếu orderCode", data: null };

    const admin = createAdminClient();
    const { data: order, error: orderError } = await admin
      .from("billing_orders")
      .select("id, user_id, package_id, amount_vnd, status")
      .eq("order_code", orderCode)
      .single();
    if (orderError || !order) {
      return { error: "Đơn không tồn tại", data: null };
    }
    if (order.status !== "pending") {
      return { error: `Đơn không ở trạng thái pending (${order.status})`, data: null };
    }
    if (!isPurchasablePackage(order.package_id as string)) {
      return { error: "Gói không còn bán", data: null };
    }
    const pkg = PACKAGES[order.package_id as keyof typeof PACKAGES];

    const { data, error } = await admin.rpc("apply_billing_order", {
      p_order_code: orderCode,
      p_gateway_tx_id: `manual:${orderCode}:${Date.now()}`,
      p_plan: pkg.plan,
      p_credits: pkg.credits,
      p_duration_days: pkg.durationDays,
      p_payload: { approvedBy: adminUser.email, note: note || null },
    });
    if (error) return { error: error.message, data: null };

    // Biên lai như luồng webhook — lỗi mail không rollback đơn đã chốt.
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
          refKey: orderCode,
          template: paymentReceiptEmail({
            orderCode,
            packageName: pkg.name,
            amountVnd: order.amount_vnd as number,
            plan: (profile?.plan as string | undefined) ?? pkg.plan ?? "free",
            expiresAt: (profile?.plan_expires_at as string | null | undefined) ?? null,
            balanceAfter:
              ((data ?? {}) as { balance_after?: number }).balance_after ?? null,
          }),
        });
      }
    } catch {
      // Đã log trong client — đơn vẫn chốt thành công.
    }

    revalidatePath("/admin");
    return { error: null, data: { orderCode } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Cộng/trừ credit thủ công qua RPC grant_credits (khóa dòng + ghi sổ). */
export async function adjustCreditsManuallyAction(
  formData: FormData
): Promise<AdminActionResult> {
  try {
    await requireAdmin();
    const userId = String(formData.get("userId") ?? "").trim();
    const amount = Number(formData.get("amount") ?? 0);
    const note = String(formData.get("note") ?? "").trim();
    if (!userId) return { error: "Thiếu userId", data: null };
    if (!Number.isInteger(amount) || amount === 0) {
      return { error: "Số credit phải là số nguyên khác 0", data: null };
    }
    if (!note) return { error: "Bắt buộc ghi lý do", data: null };

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("grant_credits", {
      p_user_id: userId,
      p_amount: amount,
      p_reason: `admin:${note}`,
    });
    if (error) return { error: error.message, data: null };

    revalidatePath("/admin");
    return { error: null, data: { balanceAfter: data } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}
