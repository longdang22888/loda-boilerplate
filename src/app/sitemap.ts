import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base =
    process.env.NEXT_PUBLIC_APP_URL ?? "https://app.yourdomain.com";
  const now = new Date();
  return ["/", "/terms", "/privacy", "/refund"].map((path) => ({
    url: `${base}${path}`,
    lastModified: now,
  }));
}
