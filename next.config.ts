import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const tunuBuildVersion = process.env.TUNU_BUILD_VERSION || `${Date.now()}`;

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.pexels.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=()" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "Origin-Agent-Cluster", value: "?1" },
];

const noStoreHeaders = [
  { key: "Cache-Control", value: "private, no-store, no-cache, must-revalidate, max-age=0" },
  { key: "Pragma", value: "no-cache" },
  { key: "CDN-Cache-Control", value: "no-store" },
  { key: "Cloudflare-CDN-Cache-Control", value: "no-store" },
];

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_TUNU_BUILD_VERSION: tunuBuildVersion,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.pexels.com",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "^www\\.jointunu\\.com$" }],
        destination: "https://jointunu.com/:path*",
        permanent: true,
      },
      {
        source: "/",
        has: [{ type: "host", value: "^app\\.jointunu\\.com$" }],
        destination: "/app/swipe",
        permanent: false,
      },
      {
        source: "/",
        has: [{ type: "host", value: "^admin\\.jointunu\\.com$" }],
        destination: "https://admin.jointunu.com/admin",
        permanent: false,
      },
      {
        source: "/admin/analytics",
        has: [{ type: "host", value: "^admin\\.jointunu\\.com$" }],
        destination: "/admin/product-signals",
        permanent: false,
      },
      {
        source: "/admin/:path*",
        has: [{ type: "host", value: "^jointunu\\.com$" }],
        destination: "https://admin.jointunu.com/admin/:path*",
        permanent: false,
      },
      {
        source: "/admin/:path*",
        has: [{ type: "host", value: "^app\\.jointunu\\.com$" }],
        destination: "https://admin.jointunu.com/admin/:path*",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        // App documents must never be served stale. Every navigation to
        // /app/* fetches a fresh server-rendered response so the installed PWA
        // always shows the current UI after a deployment.
        source: "/app/:path*",
        headers: noStoreHeaders,
      },
      {
        source: "/admin/:path*",
        headers: [
          ...noStoreHeaders,
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/",
        has: [{ type: "host", value: "^admin\\.jointunu\\.com$" }],
        headers: [
          ...noStoreHeaders,
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        // The service worker controls the whole installed PWA. Never let a
        // browser or CDN keep an older worker after a deployment.
        source: "/sw.js",
        headers: noStoreHeaders,
      },
      {
        source: "/manifest.json",
        headers: noStoreHeaders,
      },
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

initOpenNextCloudflareForDev();

export default nextConfig;
