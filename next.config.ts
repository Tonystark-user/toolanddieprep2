import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ── Images ──────────────────────────────────────────────────────────────────
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        pathname: "/v0/b/**",
      },
    ],
  },

  // ── Experimental ────────────────────────────────────────────────────────────
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb", // large PDF uploads via server actions
    },
  },

  // ── Webpack: pdf-parse uses dynamic require internally ───────────────────────
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // These are Node-only packages; exclude from client bundles
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        stream: false,
        crypto: false,
        buffer: false,
      };
    }
    return config;
  },
};

export default nextConfig;

