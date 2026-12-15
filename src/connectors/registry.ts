import { createAdminClient } from "@/lib/supabase/admin";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { assertPublicSiteUrl } from "@/lib/ssrf";
import type {
  ConnectorAdapter,
  ConnectorCredentials,
  ConnectorProviderId,
  PublicConnectorManifest,
} from "./types";
import { gscAdapter } from "./gsc/adapter";
import { wordpressAdapter } from "./wordpress/adapter";

/**
 * Danh sách connector đã đăng ký — thêm provider mới (ga4, woocommerce,
 * slack, notion…) chỉ cần thêm 1 dòng ở đây, không sửa UI/API lõi.
 */
export const connectors: Record<string, ConnectorAdapter> = {
  gsc: gscAdapter,
  wordpress: wordpressAdapter,
};

/** Manifest public (thuần JSON) cho UI schema-driven. */
export function listConnectorManifests(): PublicConnectorManifest[] {
  return Object.values(connectors).map((adapter) => {
    const { credentialSchema, ...pub } = adapter.manifest;
    void credentialSchema;
    return pub;
  });
}

export function getAdapter(provider: string): ConnectorAdapter {
  const adapter = connectors[provider];
  if (!adapter) throw new Error(`Connector chưa hỗ trợ: ${provider}`);
  return adapter;
}

export function isSupportedProvider(provider: string): boolean {
  return provider in connectors;
}

/**
 * Lõi registry: đọc connection đã enable trong project, giải mã credentials,
 * tự refresh token (OAuth) và cập nhật lại DB — rồi trả client sẵn sàng gọi.
 * Throw khi connection không tồn tại / bị tắt / token expired.
 */
export async function getAuthorizedConnectorClient(
  projectId: string,
  connectionId: string,
  userId: string
): Promise<{
  provider: ConnectorProviderId;
  accountId: string;
  resourceId: string;
  credentials: ConnectorCredentials;
  client: unknown;
}> {
  if (!userId) throw new Error("Thiếu userId");
  const admin = createAdminClient();

  // Enforce ownership trước khi dùng admin client (chặn IDOR).
  const { data: project } = await admin
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .single();
  if (!project) throw new Error("Không có quyền với project này");

  const { data: connection, error } = await admin
    .from("project_connections")
    .select(
      "id, provider, resource_id, is_enabled, provider_accounts(id, user_id, encrypted_credentials, status)"
    )
    .eq("id", connectionId)
    .eq("project_id", projectId)
    .eq("is_enabled", true)
    .single();

  if (error || !connection) {
    throw new Error("Connection không tồn tại hoặc đang bị tắt trong project");
  }

  const provider = connection.provider as ConnectorProviderId;
  const adapter = getAdapter(provider);
  const account = connection.provider_accounts as unknown as {
    id: string;
    user_id: string;
    encrypted_credentials: string;
    status: string;
  };
  if (account.user_id !== userId) {
    throw new Error("Không có quyền với connector account này");
  }

  // Chặn SSRF: resource WordPress phải là URL công khai.
  if (provider === "wordpress") {
    await assertPublicSiteUrl(connection.resource_id);
  }

  let credentials = decryptJson<ConnectorCredentials>(
    account.encrypted_credentials
  );

  if (adapter.refreshCredentials) {
    const res = await adapter.refreshCredentials(credentials);
    if (!res.ok) {
      // Token bị thu hồi / refresh thất bại → UI hiện badge "Cần kết nối lại".
      await admin
        .from("provider_accounts")
        .update({ status: "expired", last_error: res.error ?? null })
        .eq("id", account.id);
      throw new Error(
        `Connector token hết hạn hoặc bị thu hồi — hãy kết nối lại: ${res.error ?? ""}`
      );
    }
    if (res.refreshed) {
      await admin
        .from("provider_accounts")
        .update({
          encrypted_credentials: encryptJson(res.credentials),
          status: "connected",
        })
        .eq("id", account.id);
    }
    credentials = res.credentials;
  }

  return {
    provider,
    accountId: account.id,
    resourceId: connection.resource_id,
    credentials,
    client: adapter.createClient(credentials, connection.resource_id),
  };
}

/**
 * Lấy credentials còn hạn cho 1 provider_account (dùng ở resources route).
 * Tự refresh + persist nếu cần; throw khi token expired.
 */
export async function getFreshAccountCredentials(
  accountId: string,
  userId: string
): Promise<{ provider: ConnectorProviderId; credentials: ConnectorCredentials }> {
  if (!userId) throw new Error("Thiếu userId");
  const admin = createAdminClient();
  const { data: account, error } = await admin
    .from("provider_accounts")
    .select("id, user_id, provider, encrypted_credentials")
    .eq("id", accountId)
    .eq("user_id", userId)
    .single();
  if (error || !account) throw new Error("Không tìm thấy provider_account");

  const provider = account.provider as ConnectorProviderId;
  const adapter = getAdapter(provider);
  let credentials = decryptJson<ConnectorCredentials>(
    account.encrypted_credentials
  );

  if (adapter.refreshCredentials) {
    const res = await adapter.refreshCredentials(credentials);
    if (!res.ok) {
      await admin
        .from("provider_accounts")
        .update({ status: "expired", last_error: res.error ?? null })
        .eq("id", account.id);
      throw new Error("Connector token hết hạn — hãy kết nối lại");
    }
    if (res.refreshed) {
      await admin
        .from("provider_accounts")
        .update({
          encrypted_credentials: encryptJson(res.credentials),
          status: "connected",
        })
        .eq("id", account.id);
    }
    credentials = res.credentials;
  }

  return { provider, credentials };
}
