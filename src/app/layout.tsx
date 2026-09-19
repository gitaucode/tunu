import type { Metadata, Viewport } from "next";
import { BRAND_NAME } from "@/lib/brand";
import { APP_URL } from "@/lib/public-urls";
import PwaBootstrap from "./pwa-bootstrap";
import PwaOnlyGate from "./pwa-only-gate";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  applicationName: BRAND_NAME,
  title: `${BRAND_NAME} | Lesbian dating, made to feel easy`,
  description: "Lesbian dating, made to feel easy.",
  manifest: "/manifest.json?v=6",
  icons: {
    icon: [
      { url: "/pwa/tunu-app-icon-192.png?v=1", sizes: "192x192", type: "image/png" },
      { url: "/pwa/tunu-app-icon-512.png?v=1", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/pwa/tunu-app-icon-180.png?v=1", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: BRAND_NAME,
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fef6f4",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head><link rel="stylesheet" href="/api/brand/theme" /></head>
      <body>
        <PwaBootstrap />
        <PwaOnlyGate>{children}</PwaOnlyGate>
      </body>
    </html>
  );
}
