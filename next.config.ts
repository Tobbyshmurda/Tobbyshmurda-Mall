import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: "images", hostname: "images.unsplash.com" }
    ]
  }
};

export default nextConfig;