/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: {
    // Lint is run separately; keep production builds focused on type safety.
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
