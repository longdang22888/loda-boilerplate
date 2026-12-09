import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `output: 'standalone'` chỉ bật khi build Docker (VPS thuần / Coolify / Railway)
  // để không xung đột output mode khi deploy lên Vercel.
  ...(process.env.DOCKER_BUILD === "1" ? { output: "standalone" } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
