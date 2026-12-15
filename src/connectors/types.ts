import { z } from "zod";

/**
 * Chuẩn ConnectorAdapter — mọi connector triển khai theo đúng interface này.
 * Thêm provider mới: tạo `src/connectors/<id>/{manifest,adapter}.ts` +
 * 1 dòng trong `registry.ts`. Không sửa UI hay API route lõi.
 * Tool AI gắn cờ `access: read | write` khi bổ sung tools.
 */

// Mở cho mọi SaaS — DB (0005) đã bỏ CHECK, validate ở tầng app (registry).
export type ConnectorProviderId = string;
export type ConnectorAuthType = "oauth2" | "credentials";
export type ConnectorCategory = string;

export interface CredentialField {
  name: string;
  label: string;
  type: "text" | "url" | "password";
  placeholder?: string;
  required?: boolean;
}

export interface ConnectorResource {
  id: string;
  name: string;
}

export interface ConnectorManifest {
  id: string;
  name: string;
  description: string;
  category: string;
  authType: ConnectorAuthType;
  /** URL bắt đầu OAuth cho connector `oauth2` (VD: /api/connectors/google/connect). */
  oauthConnectUrl?: string;
  scopes?: string[];
  /** Field render form cho connector `credentials` (VD: site_url, username). */
  credentialFields?: CredentialField[];
  /** Schema credentials cho connector kiểu credentials (WP/Woo) */
  credentialSchema?: z.ZodType;
}

/** Manifest thuần JSON — truyền từ Server Component xuống Client Component. */
export type PublicConnectorManifest = Omit<ConnectorManifest, "credentialSchema">;

/** Kết quả testConnection — chỉ lưu DB khi `ok: true`. */
export interface ConnectionTestResult {
  ok: boolean;
  label?: string;
  error?: string;
}

export type ConnectorCredentials = Record<string, unknown>;

export interface ConnectorAdapter {
  manifest: ConnectorManifest;
  testConnection(
    credentials: ConnectorCredentials
  ): Promise<ConnectionTestResult>;
  /** Chỉ có trên connector OAuth2 (Google) — tự refresh token. */
  refreshCredentials?(credentials: ConnectorCredentials): Promise<{
    ok: boolean;
    refreshed: boolean;
    credentials: ConnectorCredentials;
    error?: string;
  }>;
  listResources(
    credentials: ConnectorCredentials
  ): Promise<ConnectorResource[]>;
  createClient(
    credentials: ConnectorCredentials,
    resourceId: string
  ): unknown;
  /** Lệnh test 1-click trên nút Test — mỗi adapter tự định nghĩa. */
  runTestAction?(client: unknown): Promise<{
    summary: string;
    details?: unknown;
  }>;
}
