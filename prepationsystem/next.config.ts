import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentUpgrade: "security",
  },
  /**
   * Dev-only: Next.js 16 refuses to hydrate the client bundle when the page is
   * served from an origin that is not explicitly allowed. Accessing the dev
   * server via `127.0.0.1` (instead of `localhost`) therefore produced a page
   * that rendered but had no React event handlers — Sign In, Sign Out and every
   * dashboard control did nothing until you used the native form fallback.
   *
   * Listing the local origins keeps hydration working no matter how the dev
   * server is addressed. This option is ignored in production builds.
   */
  allowedDevOrigins: [
    "127.0.0.1",
    "localhost",
    "0.0.0.0",
    "[::1]",
    // Container / LAN addresses commonly used to reach the dev server.
    ...((process.env.ALLOWED_DEV_ORIGINS ?? "").split(",").map((entry) => entry.trim()).filter(Boolean)),
  ],
};

export default nextConfig;
