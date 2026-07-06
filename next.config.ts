import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: {
      // Attachment uploads (quotes/invoices) go through a server action;
      // service-level cap is 20 MB, this leaves multipart overhead headroom.
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;
