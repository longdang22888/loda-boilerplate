/**
 * Structured logger core — SERVER ONLY. Một dòng JSON cho Docker/Coolify,
 * tự ẩn secret trong meta. `captureError` là điểm nối duy nhất để sau này
 * gắn Sentry/Telegram mà không sửa các route.
 */

const REDACT_RE = /password|token|secret|authorization|apikey|api_key|private_?key/i;

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] =
        REDACT_RE.test(k) || /key$/i.test(k) ? "[REDACTED]" : redact(v);
    }
    return out;
  }
  return value;
}

export type LogLevel = "info" | "warn" | "error";

function write(
  level: LogLevel,
  msg: string,
  meta?: Record<string, unknown>
): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    msg,
    ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (msg: string, meta?: Record<string, unknown>) =>
    write("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) =>
    write("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) =>
    write("error", msg, meta),
};

/** Gom lỗi về 1 điểm — sau này gắn Sentry/Telegram chỉ sửa ở đây. */
export function captureError(
  error: unknown,
  context?: Record<string, unknown>
): void {
  const err = error as { name?: string; message?: string; stack?: string };
  logger.error(err?.message ?? "Unknown error", {
    ...context,
    name: err?.name ?? "Error",
    message: err?.message ?? String(error),
    stack: err?.stack,
  });
}
