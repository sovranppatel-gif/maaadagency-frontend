import type { NextConfig } from "next";
import { resolveBackendApiUrl } from "./src/lib/backend-api";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async rewrites() {
    const backendUrl = resolveBackendApiUrl().replace(/\/api$/, "");

    return [
      {
        source: "/uploads/:path*",
        destination: `${backendUrl}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
