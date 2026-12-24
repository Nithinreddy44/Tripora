import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@tripora/design-tokens",
    "@tripora/shared-types",
    "@tripora/shared-utils",
    "@tripora/validation",
    "@tripora/api-client",
  ],
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "upload.wikimedia.org",
      },
      {
        protocol: "https",
        hostname: "thumb.wikimedia.org",
      },
      {
        protocol: "https",
        hostname: "commons.wikimedia.org",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async rewrites() {
    const internalApiUrl = process.env.INTERNAL_API_URL;
    if (!internalApiUrl && process.env.VERCEL) {
      return { beforeFiles: [], afterFiles: [], fallback: [] };
    }
    const target = internalApiUrl || "http://127.0.0.1:8000/api/v1";
    const origin = target.replace(/\/api\/v1\/?$/, "");
    return {
      beforeFiles: [
        {
          source: "/api/v1/:path*",
          destination: `${target}/:path*`,
        },
        {
          source: "/uploads/:path*",
          destination: `${origin}/uploads/:path*`,
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
