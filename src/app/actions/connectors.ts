"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireProjectOwner } from "@/lib/authz";
import { assertPublicSiteUrl } from "@/lib/ssrf";
import { assertConnectionLimit } from "@/lib/billing/entitlements";
import { encryptJson } from "@/lib/crypto";
import { getAdapter, isSupportedProvider } from "@/connectors/registry";
import { appConfig } from "@/config/app";

const MODULE_OFF: ActionResult = {
  error: "Module connectors đang tắt",
  data: null,
};

export type ActionResult = {
  error: string | null;
  data: Record<string, unknown> | null;
};

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Chưa đăng nhập");
  return { supabase, user };
}

/**
 * Nối connector kiểu credentials (API key, username/password…): đọc field theo
 * `manifest.credentialFields` → testConnection → mã hóa lưu
 * provider_accounts → gắn resource đầu tiên vào project_connections.
 * Chỉ lưu DB khi testConnection trả `ok: true`.
 */
export async function connectCredentialsAction(
  formData: FormData
): Promise<ActionResult> {
  try {
    if (!appConfig.features.connectors) return MODULE_OFF;
    const { user } = await requireUser();
    const provider = String(formData.get("provider") ?? "");
    const projectId = String(formData.get("projectId") ?? "");
    if (!provider || !isSupportedProvider(provider)) {
      return { error: "Provider không hỗ trợ", data: null };
    }
    if (!projectId) return { error: "Thiếu projectId", data: null };
    const adapter = getAdapter(provider);
    if (adapter.manifest.authType !== "credentials") {
      return { error: "Connector này dùng OAuth, không dùng form", data: null };
    }

    const raw: Record<string, string> = {};
    for (const field of adapter.manifest.credentialFields ?? []) {
      raw[field.name] = String(formData.get(field.name) ?? "");
    }

    const admin = createAdminClient();
    try {
      await requireProjectOwner(admin, user.id, projectId);
      await assertConnectionLimit(admin, user.id, projectId);
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : "Không gắn thêm được",
        data: null,
      };
    }

    // 1. Validate + test connection TRƯỚC khi lưu.
    // testConnection tự chặn SSRF (assertPublicSiteUrl).
    const test = await adapter.testConnection(raw);
    if (!test.ok) return { error: test.error ?? "Kết nối thất bại", data: null };

    // 2. Mã hóa AES-256-GCM + upsert provider_accounts.
    const { data: account, error: upsertError } = await admin
      .from("provider_accounts")
      .upsert(
        {
          user_id: user.id,
          provider,
          account_label: test.label ?? provider,
          encrypted_credentials: encryptJson(raw),
          status: "connected",
          last_error: null,
        },
        { onConflict: "user_id,provider,account_label" }
      )
      .select("id")
      .single();
    if (upsertError || !account) {
      return {
        error: upsertError?.message ?? "Lưu credentials thất bại",
        data: null,
      };
    }

    // 3. Gắn resource đầu tiên vào project (mô hình 2 lớp).
    const resources = await adapter.listResources(raw);
    const first = resources[0];
    if (!first) return { error: "Không tìm thấy resource", data: null };
    try {
      if (/^https?:\/\//i.test(first.id)) await assertPublicSiteUrl(first.id);
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : "Resource không an toàn",
        data: null,
      };
    }
    const { error: attachError } = await admin
      .from("project_connections")
      .upsert(
        {
          project_id: projectId,
          provider_account_id: account.id,
          provider,
          resource_id: first.id,
          resource_name: first.name,
          is_enabled: true,
        },
        { onConflict: "project_id,provider,resource_id" }
      );
    if (attachError) return { error: attachError.message, data: null };

    revalidatePath(`/projects/${projectId}/connectors`);
    return { error: null, data: { accountId: account.id } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Gắn 1 resource (site, property, cửa hàng…) của provider_account vào project. */
export async function attachResourceAction(
  formData: FormData
): Promise<ActionResult> {
  try {
    if (!appConfig.features.connectors) return MODULE_OFF;
    const { user } = await requireUser();
    const projectId = String(formData.get("projectId") ?? "");
    const accountId = String(formData.get("accountId") ?? "");
    const resourceId = String(formData.get("resourceId") ?? "");
    if (!projectId || !accountId || !resourceId) {
      return { error: "Thiếu tham số", data: null };
    }

    const admin = createAdminClient();
    try {
      await requireProjectOwner(admin, user.id, projectId);
      await assertConnectionLimit(admin, user.id, projectId);
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : "Không gắn thêm được",
        data: null,
      };
    }
    const { data: account } = await admin
      .from("provider_accounts")
      .select("id, user_id, provider")
      .eq("id", accountId)
      .eq("user_id", user.id)
      .single();
    if (!account) return { error: "Không có quyền với account này", data: null };
    if (!isSupportedProvider(account.provider)) {
      return { error: "Provider không hỗ trợ", data: null };
    }
    // Chặn SSRF qua resourceId dạng URL tự nhập (mọi provider).
    try {
      if (/^https?:\/\//i.test(resourceId)) await assertPublicSiteUrl(resourceId);
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : "resourceId không an toàn",
        data: null,
      };
    }

    const { error } = await admin
      .from("project_connections")
      .upsert(
        {
          project_id: projectId,
          provider_account_id: account.id,
          provider: account.provider,
          resource_id: resourceId,
          resource_name: resourceId,
          is_enabled: true,
        },
        { onConflict: "project_id,provider,resource_id" }
      );
    if (error) return { error: error.message, data: null };

    revalidatePath(`/projects/${projectId}/connectors`);
    return { error: null, data: { attached: resourceId } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Bật/tắt connection trong project. */
export async function toggleConnectionAction(
  connectionId: string,
  projectId: string,
  enabled: boolean
): Promise<ActionResult> {
  try {
    if (!appConfig.features.connectors) return MODULE_OFF;
    const { user } = await requireUser();
    const admin = createAdminClient();
    try {
      await requireProjectOwner(admin, user.id, projectId);
    } catch {
      return { error: "Không có quyền với project này", data: null };
    }
    const { error } = await admin
      .from("project_connections")
      .update({ is_enabled: enabled })
      .eq("id", connectionId)
      .eq("project_id", projectId);
    if (error) return { error: error.message, data: null };

    revalidatePath(`/projects/${projectId}/connectors`);
    return { error: null, data: { connectionId, enabled } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Gỡ connection khỏi project (provider_account giữ lại để tái dùng project khác). */
export async function disconnectConnectionAction(
  connectionId: string,
  projectId: string
): Promise<ActionResult> {
  try {
    if (!appConfig.features.connectors) return MODULE_OFF;
    const { user } = await requireUser();
    const admin = createAdminClient();
    try {
      await requireProjectOwner(admin, user.id, projectId);
    } catch {
      return { error: "Không có quyền với project này", data: null };
    }
    const { error } = await admin
      .from("project_connections")
      .delete()
      .eq("id", connectionId)
      .eq("project_id", projectId);
    if (error) return { error: error.message, data: null };

    revalidatePath(`/projects/${projectId}/connectors`);
    return { error: null, data: { removed: connectionId } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}
