/**
 * Helper Google OAuth2 dùng chung cho các connector Google (nếu dự án sử dụng).
 * Chỉ dùng ở server. Client credentials đến từ biến:
 *   GOOGLE_CONNECTOR_CLIENT_ID / GOOGLE_CONNECTOR_SECRET / GOOGLE_CONNECTOR_REDIRECT_URI
 */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";

export type GoogleCredentials = {
  access_token: string;
  refresh_token?: string;
  expires_at: number; // epoch ms
  scope?: string;
};

export function googleConnectorConfig() {
  const clientId = process.env.GOOGLE_CONNECTOR_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CONNECTOR_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_CONNECTOR_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      "Thiếu GOOGLE_CONNECTOR_CLIENT_ID / SECRET / REDIRECT_URI — xem DEPLOY.md"
    );
  }
  return { clientId, clientSecret, redirectUri };
}

/** URL ủy quyền — `access_type=offline` + `prompt=consent` để luôn nhận refresh_token. */
export function buildGoogleAuthUrl({
  scopes,
  state,
}: {
  scopes: string[];
  state: string;
}): string {
  const { clientId, redirectUri } = googleConnectorConfig();
  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("scope", scopes.join(" "));
  url.searchParams.set("state", state);
  return url.toString();
}

/** Đổi authorization code lấy token. */
export async function exchangeGoogleCode(
  code: string
): Promise<GoogleCredentials> {
  const { clientId, clientSecret, redirectUri } = googleConnectorConfig();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`Google token exchange thất bại: ${JSON.stringify(data)}`);
  }
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + Number(data.expires_in ?? 3600) * 1000,
    scope: data.scope,
  };
}

/**
 * Đảm bảo access_token còn hạn (refresh nếu còn < 2 phút).
 * Trả `{ ok, refreshed, credentials, error? }` — `ok: false` nghĩa là token
 * bị thu hồi/hỏng, caller phải đánh dấu `provider_accounts.status = 'expired'`.
 */
export async function ensureFreshGoogleToken(
  creds: GoogleCredentials
): Promise<{
  ok: boolean;
  refreshed: boolean;
  credentials: GoogleCredentials;
  error?: string;
}> {
  const stillValid = creds.expires_at - Date.now() > 2 * 60 * 1000;
  if (stillValid || !creds.refresh_token) {
    return { ok: true, refreshed: false, credentials: creds };
  }

  const { clientId, clientSecret } = googleConnectorConfig();
  try {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: creds.refresh_token,
        grant_type: "refresh_token",
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      return {
        ok: false,
        refreshed: false,
        credentials: creds,
        error: `Google refresh_token thất bại: ${data.error ?? "unknown"}`,
      };
    }
    return {
      ok: true,
      refreshed: true,
      credentials: {
        ...creds,
        access_token: data.access_token,
        expires_at: Date.now() + Number(data.expires_in ?? 3600) * 1000,
      },
    };
  } catch (err) {
    return {
      ok: false,
      refreshed: false,
      credentials: creds,
      error: err instanceof Error ? err.message : "Unknown refresh error",
    };
  }
}

/** Lấy email Google làm `account_label` hiển thị ngoài UI. */
export async function fetchGoogleUserEmail(
  accessToken: string
): Promise<string> {
  const res = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok || !data.email) {
    throw new Error(
      `Không lấy được email Google: ${JSON.stringify(data).slice(0, 200)}`
    );
  }
  return data.email as string;
}
