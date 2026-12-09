import crypto from "node:crypto";

/**
 * Lớp bảo mật connector — chỉ dùng ở server (Server Actions / Route Handlers).
 * Không bao giờ import từ Client Component.
 */

// ---- AES-256-GCM cho credentials ----

function encryptionKey(): Buffer {
  const hex = process.env.ENCRYPTION_KEY;
  if (!hex || hex.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      "ENCRYPTION_KEY phải là 64 ký tự hex (32 bytes) — sinh bằng `openssl rand -hex 32`"
    );
  }
  return Buffer.from(hex, "hex");
}

/** Mã hóa object credentials thành chuỗi `ivHex:authTagHex:cipherHex`. */
export function encryptJson(value: Record<string, unknown>): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const plain = Buffer.from(JSON.stringify(value), "utf8");
  const cipherText = Buffer.concat([cipher.update(plain), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${cipherText.toString("hex")}`;
}

/** Giải mã chuỗi `ivHex:authTagHex:cipherHex` — throw nếu dữ liệu bị sửa đổi. */
export function decryptJson<T = Record<string, unknown>>(stored: string): T {
  const [ivHex, authTagHex, cipherHex] = stored.split(":");
  if (!ivHex || !authTagHex || !cipherHex) {
    throw new Error("Định dạng encrypted_credentials không hợp lệ");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);
  return JSON.parse(plain.toString("utf8")) as T;
}

// ---- HMAC state chống CSRF cho OAuth ----

export type OAuthStatePayload = {
  userId: string;
  projectId: string;
  provider: string;
  nonce: string;
  /** expiry (epoch giây) — payload sống 10 phút */
  exp: number;
};

function hmacKey(): string {
  const secret = process.env.OAUTH_STATE_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "OAUTH_STATE_SECRET chưa cấu hình (tối thiểu 32 ký tự) — sinh bằng `openssl rand -hex 32`"
    );
  }
  return secret;
}

/** Ký payload state → `base64url(payload).base64url(hmac)`. */
export function signOAuthState(
  payload: Omit<OAuthStatePayload, "exp">
): string {
  const full: OAuthStatePayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 600,
  };
  const data = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", hmacKey())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

/** Xác thực state: chữ ký timing-safe + chưa hết hạn. Throw nếu không hợp lệ. */
export function verifyOAuthState(token: string): OAuthStatePayload {
  const [data, sig] = token.split(".");
  if (!data || !sig) throw new Error("Thiếu state hoặc chữ ký");

  const expected = crypto.createHmac("sha256", hmacKey()).update(data).digest();
  const received = Buffer.from(sig, "base64url");
  if (
    received.length !== expected.length ||
    !crypto.timingSafeEqual(received, expected)
  ) {
    throw new Error("Chữ ký state không hợp lệ (CSRF?)");
  }

  const payload = JSON.parse(
    Buffer.from(data, "base64url").toString("utf8")
  ) as OAuthStatePayload;
  if (payload.exp * 1000 < Date.now()) {
    throw new Error("State đã hết hạn (quá 10 phút) — thử kết nối lại");
  }
  return payload;
}
