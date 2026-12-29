import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Ativos em public/ já estão pré-otimizados (WebP/PNG) e são servidos diretamente na CDN sob Vercel Services.
    unoptimized: true,
  },
};

export default nextConfig;
