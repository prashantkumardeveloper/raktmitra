import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@raktmitra/shared'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    const proxyTarget = process.env.INTERNAL_API_PROXY;
    if (!proxyTarget) return [];
    return [
      {
        source: '/api/:path*',
        destination: `${proxyTarget.replace(/\/+$/, '')}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
