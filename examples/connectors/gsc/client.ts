import type { GoogleCredentials } from "@/lib/google-oauth";

/**
 * GSC client — dữ liệu Search Analytics.
 * Dữ liệu GSC thường trễ ~48 giờ nên endDate lùi 2 ngày.
 */
const GSC_API = "https://www.googleapis.com/webmasters/v3";

export interface GscQueryRow {
  keys: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export type GscConnectorClient = {
  getTopQueries(args: { days?: number; rowLimit?: number }): Promise<{
    rows: GscQueryRow[];
  }>;
  getTopPages(args: { days?: number; rowLimit?: number }): Promise<{
    rows: GscQueryRow[];
  }>;
};

function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function createGscClient(
  credentials: Record<string, unknown>,
  siteUrl: string
): GscConnectorClient {
  const creds = credentials as unknown as GoogleCredentials;

  async function query(
    dimension: "query" | "page",
    { days = 28, rowLimit = 10 }: { days?: number; rowLimit?: number }
  ): Promise<{ rows: GscQueryRow[] }> {
    // Dữ liệu GSC trễ ~48h — endDate lùi 2 ngày.
    const endDate = toDateString(
      new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
    );
    const startDate = toDateString(
      new Date(Date.now() - (2 + days) * 24 * 60 * 60 * 1000)
    );

    const res = await fetch(
      `${GSC_API}/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          startDate,
          endDate,
          dimensions: [dimension],
          rowLimit: Math.min(rowLimit, 250),
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        `GSC API lỗi ${res.status}: ${JSON.stringify(data).slice(0, 300)}`
      );
    }
    return { rows: (data.rows ?? []) as GscQueryRow[] };
  }

  return {
    getTopQueries: (args) => query("query", args),
    getTopPages: (args) => query("page", args),
  };
}
