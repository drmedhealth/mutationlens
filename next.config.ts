import type { NextConfig } from "next";

/**
 * MutationLens is fully client-side: it is exported as static HTML/JS into `out/`, reads public
 * data APIs and (optionally) AI providers directly from the browser. There is no MutationLens
 * server.
 * Security headers (including the CSP) are set by the host; see `render.yaml`.
 */
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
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
