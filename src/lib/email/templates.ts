import { appConfig } from "@/config/app";

/**
 * Mẫu email giao dịch gọn nhẹ (HTML + text). Dùng `appConfig.name` và
 * `NEXT_PUBLIC_APP_URL` nên clone SaaS mới không phải sửa template.
 */

function billingUrl(): string {
  return `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/billing`;
}

function shell(title: string, innerHtml: string): string {
  return `<!doctype html><html lang="vi"><body style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111">
<h2 style="margin:0 0 16px">${title}</h2>
${innerHtml}
<p style="margin-top:24px;font-size:12px;color:#666">${appConfig.name} — email tự động, vui lòng không trả lời.</p>
</body></html>`;
}

export type EmailTemplate = {
  subject: string;
  html: string;
  text: string;
};

/** Biên lai kích hoạt gói ngay trong webhook. */
export function paymentReceiptEmail(args: {
  orderCode: string;
  packageName: string;
  amountVnd: number;
  plan: string;
  expiresAt: string | null;
  balanceAfter: number | null;
}): EmailTemplate {
  const subject = `[${appConfig.name}] Đã nhận ${args.amountVnd.toLocaleString("vi-VN")}đ — đơn ${args.orderCode}`;
  const rows = [
    `Đơn hàng: <b>${args.orderCode}</b>`,
    `Gói: <b>${args.packageName}</b>`,
    `Số tiền: <b>${args.amountVnd.toLocaleString("vi-VN")}đ</b>`,
    `Gói hiện tại: <b>${args.plan}</b>`,
    args.expiresAt
      ? `Hạn dùng: <b>${new Date(args.expiresAt).toLocaleString("vi-VN")}</b>`
      : `Hạn dùng: <b>không thời hạn</b>`,
    args.balanceAfter !== null ? `Credit còn lại: <b>${args.balanceAfter}</b>` : "",
  ]
    .filter(Boolean)
    .map((r) => `<p style="margin:4px 0">${r}</p>`)
    .join("");
  return {
    subject,
    html: shell(
      "Thanh toán thành công",
      `${rows}<p style="margin-top:16px"><a href="${billingUrl()}">Mở trang Billing</a></p>`
    ),
    text: `${subject}\n${args.packageName} — ${args.amountVnd.toLocaleString("vi-VN")}đ\nGói hiện tại: ${args.plan}\nChi tiết: ${billingUrl()}`,
  };
}

/** Nhắc gia hạn trước ≤ 3 ngày — bắt buộc vì VietQR không tự trừ tiền. */
export function renewalReminderEmail(args: {
  planName: string;
  expiresAt: string;
}): EmailTemplate {
  const subject = `[${appConfig.name}] Gói ${args.planName} hết hạn ngày ${new Date(args.expiresAt).toLocaleDateString("vi-VN")} — gia hạn ngay`;
  return {
    subject,
    html: shell(
      "Gói sắp hết hạn",
      `<p>Gói <b>${args.planName}</b> của bạn hết hạn lúc <b>${new Date(args.expiresAt).toLocaleString("vi-VN")}</b>.</p>
<p>VietQR không tự gia hạn — hãy thanh toán trước giờ trên để không gián đoạn.</p>
<p><a href="${billingUrl()}">Gia hạn ngay</a></p>`
    ),
    text: `${subject}\nGia hạn tại: ${billingUrl()}`,
  };
}

/** Lời mời vào project — link chấp nhận có token dùng 1 lần. */
export function projectInvitationEmail(args: {
  projectName: string;
  inviterEmail: string;
  role: string;
  acceptUrl: string;
  expiresInDays: number;
}): EmailTemplate {
  const subject = `[${appConfig.name}] Bạn được mời vào project ${args.projectName} (quyền ${args.role})`;
  return {
    subject,
    html: shell(
      "Lời mời tham gia project",
      `<p><b>${args.inviterEmail}</b> mời bạn tham gia project <b>${args.projectName}</b> với quyền <b>${args.role}</b>.</p>
<p>Link hết hạn sau ${args.expiresInDays} ngày và chỉ dùng cho đúng email được mời.</p>
<p><a href="${args.acceptUrl}">Chấp nhận lời mời</a></p>`
    ),
    text: `${subject}\nChấp nhận tại: ${args.acceptUrl}\nHết hạn sau ${args.expiresInDays} ngày.`,
  };
}

/** Báo gói đã về free — credit còn dư giữ nguyên. */
export function planExpiredEmail(args: { billingUrlText?: string }): EmailTemplate {
  const subject = `[${appConfig.name}] Gói đã chuyển về Free`;
  return {
    subject,
    html: shell(
      "Gói đã hết hạn",
      `<p>Gói trả phí của bạn đã hết hạn và chuyển về <b>Free</b>. Credit còn dư được giữ nguyên.</p>
<p><a href="${billingUrl()}">Nâng gói lại</a></p>`
    ),
    text: `${subject}\n${args.billingUrlText ?? billingUrl()}`,
  };
}
