import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Legacy spelling aliases only. Do NOT add /Materials → /materials here:
  // Next redirect matching is case-insensitive, so that rule 307-loops on
  // /materials itself (ERR_TOO_MANY_REDIRECTS). Case folds live in src/proxy.ts.
  async redirects() {
    return [
      {
        source: "/materialy",
        destination: "/student/materials",
        permanent: false,
      },
      {
        source: "/Materialy",
        destination: "/student/materials",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
