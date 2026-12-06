import { SHOPEE_IMAGE_HOSTS } from "./lib/shopee";
import { SHEIN_IMAGE_HOSTS } from "./lib/affiliate-product";
import type { NextConfig } from "next";

const privateSections =
  "(dashboard|editor|analytics|settings|shortener|affiliates|login|register|api)";
const nextConfig: NextConfig = {
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  images: {
    qualities: [75, 95],
    imageSizes: [32, 48, 64, 96, 128, 256, 384, 512, 544, 576],
    remotePatterns: [
      ...SHEIN_IMAGE_HOSTS.map(hostname => ({ protocol: "https" as const, hostname, port: "", pathname: "/**" })),
      ...SHOPEE_IMAGE_HOSTS.map(hostname => ({ protocol: "https" as const, hostname, port: "", pathname: "/file/**", search: "" })),
      {
        protocol: "https",
        hostname: "i.imgur.com",
        port: "",
        pathname: "/**",
        search: "",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "pub-3c3ccbdbe8fc4c549da6395dafe46d03.r2.dev",
        port: "",
        pathname: "/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/downloads/gatree-capture-version.json",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "no-cache" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      ...["", "/en", "/pt-BR"].map((locale) => ({
        source: `${locale}/${privateSections}/:path*`,
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      })),
    ];
  },
};
export default nextConfig;
