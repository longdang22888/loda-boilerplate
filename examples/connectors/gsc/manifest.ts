import type { ConnectorManifest } from "@/connectors/types";

/** Scopes GSC Chặng 2 — dùng chung cho connect route + auth. */
export const GSC_SCOPES = [
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
];

export const gscManifest: ConnectorManifest = {
  id: "gsc",
  name: "Google Search Console",
  description: "Dữ liệu từ khóa & trang Google Search của project",
  category: "Google",
  authType: "oauth2",
  oauthConnectUrl: "/api/connectors/google/connect",
  scopes: GSC_SCOPES,
};
