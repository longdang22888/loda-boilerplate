import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import type { EmailTemplate } from "./templates";

export type EmailKind =
  | "receipt"
  | "renewal_3d"
  | "plan_expired"
  | "team_invite";

export type SendResult =
  | { ok: true; providerId: string | null }
  | { ok: false; skipped?: boolean; reason: string };

async function logEmail(args: {
  userId: string;
  kind: EmailKind;
  refKey: string;
  status: "sent" | "failed" | "skipped";
  providerId?: string | null;
  error?: string | null;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("email_logs").upsert(
      {
        user_id: args.userId,
        kind: args.kind,
        ref_key: args.refKey,
        status: args.status,
        provider_id: args.providerId ?? null,
        error: args.error ?? null,
      },
      { onConflict: "kind,ref_key" }
    );
  } catch {
    // Ghi log thất bại cũng không được làm hỏng luồng chính.
  }
}

/**
 * Gửi mail giao dịch qua Resend REST API (không SDK).
 * - Đã `'sent'` theo (kind, refKey) → bỏ qua ngay (chống spam khi cron lặp).
 * - Thiếu `RESEND_API_KEY`/`EMAIL_FROM` → ghi `'skipped'`, không crash app.
 * - KHÔNG BAO GIỜ throw — luôn trả SendResult để webhook/cron an toàn.
 */
export async function sendTransactionalEmail(args: {
  userId: string;
  to: string;
  kind: EmailKind;
  refKey: string;
  template: EmailTemplate;
}): Promise<SendResult> {
  try {
    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("email_logs")
      .select("status")
      .eq("kind", args.kind)
      .eq("ref_key", args.refKey)
      .single();
    if (existing?.status === "sent") {
      return { ok: false, skipped: true, reason: "đã gửi trước đó" };
    }

    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!apiKey || !from) {
      await logEmail({
        userId: args.userId,
        kind: args.kind,
        refKey: args.refKey,
        status: "skipped",
        error: "thiếu RESEND_API_KEY/EMAIL_FROM",
      });
      logger.warn("email.skipped", {
        kind: args.kind,
        reason: "thiếu RESEND_API_KEY/EMAIL_FROM",
      });
      return { ok: false, skipped: true, reason: "chưa cấu hình mail" };
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [args.to],
        subject: args.template.subject,
        html: args.template.html,
        text: args.template.text,
      }),
    });
    const json = (await res.json().catch(() => null)) as {
      id?: string;
      message?: string;
    } | null;
    if (!res.ok) {
      await logEmail({
        userId: args.userId,
        kind: args.kind,
        refKey: args.refKey,
        status: "failed",
        error: json?.message ?? `Resend HTTP ${res.status}`,
      });
      return { ok: false, reason: json?.message ?? `Resend HTTP ${res.status}` };
    }

    await logEmail({
      userId: args.userId,
      kind: args.kind,
      refKey: args.refKey,
      status: "sent",
      providerId: json?.id ?? null,
    });
    return { ok: true, providerId: json?.id ?? null };
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Lỗi không rõ";
    await logEmail({
      userId: args.userId,
      kind: args.kind,
      refKey: args.refKey,
      status: "failed",
      error: reason,
    });
    return { ok: false, reason };
  }
}
