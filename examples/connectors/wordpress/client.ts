import { fetchPublicUrl } from "@/lib/ssrf";

export type WordPressCredentials = {
  site_url: string;
  username: string;
  application_password: string;
};

export type WordPressConnectorClient = {
  listPosts(limit?: number): Promise<
    Array<{ id: number; title: string; status: string; link: string }>
  >;
  listCategories(limit?: number): Promise<Array<{ id: number; name: string }>>;
  createDraftPost(args: {
    title: string;
    content?: string;
  }): Promise<{ id: number; link: string; status: string }>;
};

function basicHeader(creds: WordPressCredentials): string {
  return `Basic ${Buffer.from(
    `${creds.username}:${creds.application_password}`
  ).toString("base64")}`;
}

/** URL chuẩn hóa: bỏ dấu `/` cuối, gọi thẳng REST API. */
export function normalizeSiteUrl(siteUrl: string): string {
  return siteUrl.trim().replace(/\/+$/, "");
}

export function createWordPressClient(
  credentials: Record<string, unknown>,
  resourceId: string
): WordPressConnectorClient {
  const creds = credentials as unknown as WordPressCredentials;
  const base = normalizeSiteUrl(resourceId || creds.site_url);
  const headers = {
    Authorization: basicHeader(creds),
    "Content-Type": "application/json",
  };

  async function get<T>(path: string): Promise<T> {
    const res = await fetchPublicUrl(`${base}${path}`, { headers });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        `WordPress API lỗi ${res.status}: ${JSON.stringify(data).slice(0, 300)}`
      );
    }
    return data as T;
  }

  return {
    async listPosts(limit = 10) {
      const data = await get<
        Array<{ id: number; title: { rendered: string }; status: string; link: string }>
      >(`/wp-json/wp/v2/posts?per_page=${Math.min(limit, 100)}`);
      return data.map((p) => ({
        id: p.id,
        title: p.title.rendered,
        status: p.status,
        link: p.link,
      }));
    },

    async listCategories(limit = 20) {
      const data = await get<Array<{ id: number; name: string }>>(
        `/wp-json/wp/v2/categories?per_page=${Math.min(limit, 100)}`
      );
      return data.map((c) => ({ id: c.id, name: c.name }));
    },

    async createDraftPost({ title, content }) {
      // AN TOÀN: luôn ép cứng status draft — không bao giờ publish trực tiếp.
      const res = await fetchPublicUrl(`${base}/wp-json/wp/v2/posts`, {
        method: "POST",
        headers,
        body: JSON.stringify({ title, content, status: "draft" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          `Tạo nháp WordPress thất bại ${res.status}: ${JSON.stringify(data).slice(0, 300)}`
        );
      }
      return { id: data.id, link: data.link, status: data.status as string };
    },
  };
}
