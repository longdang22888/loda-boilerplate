import crypto from "node:crypto";

/**
 * Prefix + sinh mã đơn — SERVER ONLY (đọc env, dùng node:crypto).
 * Mỗi SaaS clone ra nên đặt `ORDER_CODE_PREFIX` riêng — bắt buộc khi
 * nhiều app dùng chung 1 tài khoản ngân hàng SePay, nếu không webhook
 * sẽ đọc nhầm đơn của nhau.
 */
const ORDER_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function getOrderCodePrefix(): string {
  const raw = (process.env.ORDER_CODE_PREFIX ?? "LODA").toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(raw)) {
    throw new Error("ORDER_CODE_PREFIX phải 2–6 ký tự A-Z/0-9");
  }
  return raw;
}

/** Sinh mã đơn `PREFIX + 7 ký tự` — khớp regex của webhook. */
export function buildOrderCode(): string {
  const prefix = getOrderCodePrefix();
  const bytes = crypto.randomBytes(7);
  let suffix = "";
  for (const b of bytes) suffix += ORDER_CODE_ALPHABET[b % ORDER_CODE_ALPHABET.length];
  return `${prefix}${suffix}`;
}

/** Regex tách mã đơn từ nội dung chuyển khoản — build theo prefix. */
export function orderCodeRegex(): RegExp {
  return new RegExp(`${getOrderCodePrefix()}[A-HJ-KM-NP-Z2-9]{6,8}`);
}
