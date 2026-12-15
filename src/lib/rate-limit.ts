import { NextResponse } from "next/server";

/**
 * Rate limiting core — SERVER ONLY. Interface `RateLimitStore` để sau này
 * thay bằng Redis/Upstash mà không sửa các route.
 */

export interface RateLimitStore {
  consume(
    key: string,
    limit: number,
    windowMs: number
  ): { ok: boolean; remaining: number; resetAt: number };
}

type Bucket = { count: number; resetAt: number };

const MAX_KEYS = 10_000;

/** Fixed window trên RAM — đủ cho 1 VPS, tự dọn entry hết hạn. */
class MemoryRateLimitStore implements RateLimitStore {
  private buckets = new Map<string, Bucket>();

  consume(key: string, limit: number, windowMs: number) {
    const now = Date.now();
    // Dọn entry hết hạn mỗi lần gọi khi Map phình to.
    if (this.buckets.size >= MAX_KEYS) {
      for (const [k, b] of this.buckets) {
        if (b.resetAt <= now) this.buckets.delete(k);
        if (this.buckets.size < MAX_KEYS) break;
      }
      // Vẫn đầy (toàn key còn hạn) → chặn để bảo vệ RAM.
      if (this.buckets.size >= MAX_KEYS) {
        return { ok: false, remaining: 0, resetAt: now + windowMs };
      }
    }
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      const fresh = { count: 1, resetAt: now + windowMs };
      this.buckets.set(key, fresh);
      return { ok: true, remaining: limit - 1, resetAt: fresh.resetAt };
    }
    bucket.count++;
    return {
      ok: bucket.count <= limit,
      remaining: Math.max(0, limit - bucket.count),
      resetAt: bucket.resetAt,
    };
  }
}

let defaultStore: RateLimitStore | null = null;

export function getRateLimitStore(): RateLimitStore {
  if (!defaultStore) defaultStore = new MemoryRateLimitStore();
  return defaultStore;
}

/** Test/seeding: thay store mặc định. */
export function setRateLimitStore(store: RateLimitStore | null): void {
  defaultStore = store;
}

export function checkRateLimit(
  key: string,
  opts: { limit: number; windowMs: number }
): { ok: boolean; remaining: number; resetAt: number } {
  return getRateLimitStore().consume(key, opts.limit, opts.windowMs);
}

/** IP đầu tiên trong x-forwarded-for, fallback x-real-ip → "unknown". */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = request.headers.get("x-real-ip")?.trim();
  return real || "unknown";
}

/** 429 kèm header Retry-After (giây). */
export function rateLimitResponse(resetAt: number): NextResponse {
  const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  return NextResponse.json(
    { error: "Quá nhiều yêu cầu, thử lại sau" },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfter) },
    }
  );
}
