/**
 * Validate file trước khi cấp Signed Upload URL — isomorphic
 * (dùng được cả server lẫn browser để báo lỗi sớm).
 */

export const DEFAULT_ALLOWED_MIMES: string[] = [
  "text/csv",
  "text/plain",
  "application/json",
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

export const DEFAULT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

/** Tên file an toàn: bỏ path traversal, ký tự điều khiển, tối đa 120 ký tự. */
export function sanitizeFileName(name: string): string {
  const base = name
    .replace(/[\\/]/g, "-") // chặn ../ và đường dẫn
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\.\.+/g, ".")
    .trim()
    .replace(/^\.+/, "");
  const clean = base || "file";
  if (clean.length <= 120) return clean;
  // Giữ đuôi extension khi cắt ngắn.
  const dot = clean.lastIndexOf(".");
  if (dot > 0 && clean.length - dot <= 12) {
    return clean.slice(0, 120 - (clean.length - dot)) + clean.slice(dot);
  }
  return clean.slice(0, 120);
}

export function validateFileMeta(
  meta: { name: string; mimeType: string; sizeBytes: number },
  opts?: { allowedMimes?: string[]; maxBytes?: number }
): void {
  const allowed = opts?.allowedMimes ?? DEFAULT_ALLOWED_MIMES;
  const max = opts?.maxBytes ?? DEFAULT_MAX_BYTES;
  if (!meta.name || !meta.name.trim()) throw new Error("Thiếu tên file");
  if (!allowed.includes(meta.mimeType)) {
    throw new Error(`Định dạng không hỗ trợ: ${meta.mimeType}`);
  }
  if (!Number.isFinite(meta.sizeBytes) || meta.sizeBytes <= 0) {
    throw new Error("Dung lượng file không hợp lệ");
  }
  if (meta.sizeBytes > max) {
    throw new Error(
      `File vượt quá ${(max / 1024 / 1024).toFixed(0)} MB`
    );
  }
}
