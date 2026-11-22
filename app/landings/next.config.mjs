// next.config.mjs — wakii landings (HOI-13).
// Port của doltech apps/landing-blog/next.config.js, giữ minimum:
// - doltech chạy basePath '/category' + redirect /category/* → /* (serve CMS urls);
//   wakii serve thẳng ở root, giữ redirect 301 /category/* → /* cho parity URL.
// - transpilePackages: @wakii/fe-shared consumed qua source (TS) — Next phải
//   transpile (pattern apps/* wakii; shell dùng rspack resolve tương tự).
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@wakii/fe-shared'],
  async redirects() {
    return [
      {
        source: '/category/:path*',
        destination: '/:path*',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
