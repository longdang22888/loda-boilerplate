import { createAdminClient } from "@/lib/supabase/admin";
import { decryptJson } from "@/lib/crypto";
import { getAiProviderSpec } from "./catalog";
import type { ResolvedAiKey } from "./types";

/**
 * Phân giải key cho 1 provider — SERVER ONLY (đụng key thô + service_role).
 * Thứ tự: BYOK đang bật → system key env → throw hướng dẫn cấu hình.
 */

export function maskApiKey(raw: string): string {
  const t = raw.trim();
  if (t.length <= 8) return `${t.slice(0, 2)}...${t.slice(-2)}`;
  return `${t.slice(0, 4)}...${t.slice(-4)}`;
}

/** Gọi endpoint nhẹ nhất để kiểm tra key thật trước khi lưu BYOK. */
export async function testAiKey(
  provider: string,
  apiKey: string
): Promise<{ ok: boolean; error?: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, error: "Thiếu API key" };
  try {
    const spec = getAiProviderSpec(provider);
    let url: string;
    let headers: Record<string, string>;
    if (provider === "gemini") {
      url = `${spec.baseUrl}/v1beta/models?key=${encodeURIComponent(key)}`;
      headers = {};
    } else {
      url = `${spec.baseUrl}/v1/models`;
      headers = { Authorization: `Bearer ${key}` };
    }
    const res = await fetch(url, { headers });
    if (!res.ok) {
      return { ok: false, error: `Key không hợp lệ (HTTP ${res.status})` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không gọi được API",
    };
  }
}

export async function resolveAiKey(
  userId: string,
  provider: string,
  opts?: { preferByok?: boolean; allowSystemFallback?: boolean }
): Promise<ResolvedAiKey> {
  const spec = getAiProviderSpec(provider);
  const preferByok = opts?.preferByok !== false;
  const allowSystem = opts?.allowSystemFallback !== false;

  if (preferByok) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("user_ai_keys")
      .select("encrypted_api_key, default_model")
      .eq("user_id", userId)
      .eq("provider", provider)
      .eq("is_enabled", true)
      .single();
    if (data?.encrypted_api_key) {
      const { apiKey } = decryptJson<{ apiKey: string }>(
        data.encrypted_api_key as string
      );
      return {
        provider,
        apiKey,
        baseUrl: spec.baseUrl,
        source: "byok",
        model: (data.default_model as string) || spec.defaultChatModel,
      };
    }
  }

  if (allowSystem) {
    const systemKey = (process.env[spec.envVar] ?? "").trim();
    if (systemKey) {
      return {
        provider,
        apiKey: systemKey,
        baseUrl: spec.baseUrl,
        source: "system",
        model: spec.defaultChatModel,
      };
    }
  }

  throw new Error(
    `Chưa có API key cho ${spec.name} — nhập BYOK tại /settings/ai hoặc cấu hình ${spec.envVar}`
  );
}
