import { z } from "zod";
import { assertPublicSiteUrl, fetchPublicUrl } from "@/lib/ssrf";
import type {
  ConnectionTestResult,
  ConnectorAdapter,
  ConnectorResource,
} from "@/connectors/types";
import { wordpressManifest } from "./manifest";
import {
  createWordPressClient,
  normalizeSiteUrl,
  type WordPressConnectorClient,
} from "./client";

/** Schema credentials — validate trước khi testConnection/lưu DB. */
export const wordpressCredentialSchema = z.object({
  site_url: z
    .string()
    .url()
    .transform((s) => normalizeSiteUrl(s)),
  username: z.string().min(1),
  application_password: z.string().min(1),
});

export const wordpressAdapter: ConnectorAdapter = {
  manifest: wordpressManifest,

  async testConnection(raw): Promise<ConnectionTestResult> {
    try {
      const creds = wordpressCredentialSchema.parse(raw);
      // Chặn SSRF: host công khai + validate từng hop redirect.
      const safeUrl = await assertPublicSiteUrl(creds.site_url);
      const res = await fetchPublicUrl(
        `${safeUrl}/wp-json/wp/v2/users/me`,
        {
          headers: {
            Authorization: `Basic ${Buffer.from(
              `${creds.username}:${creds.application_password}`
            ).toString("base64")}`,
          },
        }
      );
      if (!res.ok) {
        return {
          ok: false,
          error: `WordPress trả về ${res.status} — kiểm tra Application Password`,
        };
      }
      const me = await res.json();
      void me;
      return { ok: true, label: safeUrl };
    } catch (err) {
      if (err instanceof z.ZodError) {
        return { ok: false, error: err.issues.map((i) => i.message).join("; ") };
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Unknown error",
      };
    }
  },

  /** Connector credentials — không có refresh; resource duy nhất là site vừa nối. */
  async listResources(credentials): Promise<ConnectorResource[]> {
    const url = normalizeSiteUrl(String(credentials.site_url));
    return [{ id: url, name: url }];
  },

  createClient(credentials, resourceId): WordPressConnectorClient {
    return createWordPressClient(credentials, resourceId);
  },

  /** Test 1-click: tạo 1 bài NHÁP (tool write — luôn status draft). */
  async runTestAction(client) {
    const wp = client as WordPressConnectorClient;
    const draft = await wp.createDraftPost({
      title: `Test connector — ${new Date().toISOString()}`,
      content: "Bài nháp kiểm tra connector boilerplate (tool write luôn tạo draft).",
    });
    return {
      summary: `WordPress: đã tạo bài nháp #${draft.id} (status: ${draft.status})`,
      details: { link: draft.link },
    };
  },
};
