import { ensureFreshGoogleToken } from "@/lib/google-oauth";
import type { ConnectorAdapter, ConnectorResource } from "@/connectors/types";
import { gscManifest, GSC_SCOPES } from "./manifest";
import { createGscClient, type GscConnectorClient } from "./client";

const GSC_API = "https://www.googleapis.com/webmasters/v3";

export const gscAdapter: ConnectorAdapter = {
  manifest: gscManifest,

  async testConnection(credentials) {
    try {
      const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${credentials.access_token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.email) {
        return { ok: false, error: `Google token không hợp lệ: ${res.status}` };
      }
      return { ok: true, label: data.email as string };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Unknown error",
      };
    }
  },

  async refreshCredentials(credentials) {
    return ensureFreshGoogleToken(
      credentials as unknown as import("@/lib/google-oauth").GoogleCredentials
    );
  },

  /** Danh sách verified sites — bỏ site chưa xác thực quyền. */
  async listResources(credentials): Promise<ConnectorResource[]> {
    const res = await fetch(`${GSC_API}/sites`, {
      headers: { Authorization: `Bearer ${credentials.access_token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        `GSC sites API lỗi ${res.status}: ${JSON.stringify(data).slice(0, 300)}`
      );
    }
    return ((data.siteEntry ?? []) as Array<Record<string, unknown>>)
      .filter((s) => s.permissionLevel !== "siteUnverifiedUser")
      .map((s) => ({
        id: String(s.siteUrl),
        name: String(s.siteUrl),
      }));
  },

  createClient(credentials, resourceId): GscConnectorClient {
    return createGscClient(credentials, resourceId);
  },

  /** Test 1-click: đọc top 5 từ khóa 28 ngày (tool read — tự động). */
  async runTestAction(client) {
    const gsc = client as GscConnectorClient;
    const { rows } = await gsc.getTopQueries({ days: 28, rowLimit: 5 });
    return {
      summary: `GSC: ${rows.length} từ khóa top 28 ngày`,
      details: rows.map((r) => ({
        query: r.keys?.[0] ?? "",
        clicks: r.clicks,
        impressions: r.impressions,
      })),
    };
  },
};

export { GSC_SCOPES };
