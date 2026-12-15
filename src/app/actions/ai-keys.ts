"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptJson } from "@/lib/crypto";
import { appConfig } from "@/config/app";
import { getAiProviderSpec } from "@/lib/ai/catalog";
import { maskApiKey, testAiKey } from "@/lib/ai/resolve";

export type AiKeyActionResult = {
  error: string | null;
  data: Record<string, unknown> | null;
};

const MODULE_OFF: AiKeyActionResult = {
  error: "Module ai-providers đang tắt",
  data: null,
};

/** Lưu BYOK — chỉ ghi DB khi key test thật thành công. */
export async function saveAiKeyAction(
  formData: FormData
): Promise<AiKeyActionResult> {
  try {
    if (!appConfig.features.aiProviders) return MODULE_OFF;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Chưa đăng nhập", data: null };

    const parsed = z
      .object({
        provider: z.string().min(1, "Thiếu provider"),
        apiKey: z.string().trim().min(8, "API key quá ngắn"),
      })
      .safeParse({
        provider: String(formData.get("provider") ?? ""),
        apiKey: String(formData.get("apiKey") ?? ""),
      });
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ",
        data: null,
      };
    }
    const { provider, apiKey } = parsed.data;

    let spec;
    try {
      spec = getAiProviderSpec(provider);
    } catch {
      return { error: "Provider không hỗ trợ", data: null };
    }

    const test = await testAiKey(provider, apiKey);
    if (!test.ok) {
      return { error: test.error ?? "Key không hợp lệ", data: null };
    }

    const admin = createAdminClient();
    // Giữ default_model cũ nếu user đã đặt riêng.
    const { data: existing } = await admin
      .from("user_ai_keys")
      .select("default_model")
      .eq("user_id", user.id)
      .eq("provider", provider)
      .single();

    const { error } = await admin.from("user_ai_keys").upsert(
      {
        user_id: user.id,
        provider,
        key_hint: maskApiKey(apiKey),
        encrypted_api_key: encryptJson({ apiKey: apiKey.trim() }),
        default_model:
          (existing?.default_model as string | null) ?? spec.defaultChatModel,
        is_enabled: true,
      },
      { onConflict: "user_id,provider" }
    );
    if (error) return { error: error.message, data: null };

    revalidatePath("/settings/ai");
    return { error: null, data: { provider } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Bật/tắt BYOK của chính user. */
export async function toggleAiKeyAction(
  keyId: string,
  enabled: boolean
): Promise<AiKeyActionResult> {
  try {
    if (!appConfig.features.aiProviders) return MODULE_OFF;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Chưa đăng nhập", data: null };

    const { error } = await createAdminClient()
      .from("user_ai_keys")
      .update({ is_enabled: enabled })
      .eq("id", keyId)
      .eq("user_id", user.id);
    if (error) return { error: error.message, data: null };

    revalidatePath("/settings/ai");
    return { error: null, data: { keyId, enabled } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Xóa BYOK của chính user. */
export async function deleteAiKeyAction(
  keyId: string
): Promise<AiKeyActionResult> {
  try {
    if (!appConfig.features.aiProviders) return MODULE_OFF;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Chưa đăng nhập", data: null };

    const { error } = await createAdminClient()
      .from("user_ai_keys")
      .delete()
      .eq("id", keyId)
      .eq("user_id", user.id);
    if (error) return { error: error.message, data: null };

    revalidatePath("/settings/ai");
    return { error: null, data: { removed: keyId } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}
