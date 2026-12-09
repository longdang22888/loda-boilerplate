import { z } from "zod";

/**
 * Chuẩn ConnectorAdapter — mọi connector triển khai theo đúng interface này.
 * Tool AI gắn cờ `access: read | write` khi bổ sung tools (Chặng 3).
 */

export type ConnectorProviderId = "gsc" | "ga4" | "wordpress" | "woocommerce";
export type ConnectorAuthType = "oauth2" | "credentials";
export type ConnectorCategory = "Google" | "Website & Store";

export interface ConnectorResource {
  id: string;
  name: string;
}

export interface ConnectorManifest {
  id: ConnectorProviderId;
  name: string;
  description: string;
  category: ConnectorCategory;
  authType: ConnectorAuthType;
  /** Phase roadmap để UI gắn nhãn "Chặng 3" cho connector chưa active */
  activeFrom: 2 | 3;
  scopes?: string[];
  /** Schema credentials cho connector kiểu credentials (WP/Woo) */
  credentialSchema?: z.ZodType;
}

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
}
