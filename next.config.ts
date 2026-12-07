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
  // Case folds + legacy aliases. Physical pages also exist at /materials and
  // /student/materials so a stale Turbopack route table still has a hit.
  async redirects() {
    return [
      {
        source: "/Materials",
        destination: "/materials",
        permanent: false,
      },
      {
        source: "/MATERIALS",
        destination: "/materials",
        permanent: false,
      },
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
