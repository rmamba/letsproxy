/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Emit a self-contained server in .next/standalone for small Docker images.
  output: "standalone",
};

export default nextConfig;
