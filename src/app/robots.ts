import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base =
    process.env.NEXT_PUBLIC_APP_URL ?? "https://app.yourdomain.com";
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/projects", "/billing", "/admin", "/api"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
