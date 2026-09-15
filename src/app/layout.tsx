import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { BRAND_NAME } from "@/lib/brand";
import { APP_URL } from "@/lib/public-urls";
import PwaBootstrap from "./pwa-bootstrap";
import PwaOnlyGate from "./pwa-only-gate";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  applicationName: BRAND_NAME,
  title: `${BRAND_NAME} | Lesbian dating, made to feel easy`,
  description: "Lesbian dating, made to feel easy.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/pwa/tunu-192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa/tunu-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/pwa/tunu-180.png", sizes: "180x180", type: "image/png" }],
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
  themeColor: "#fff8f3",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={manrope.variable}>
      <body style={{ fontFamily: "var(--font-manrope), Arial, sans-serif" }}>
        <PwaBootstrap />
        <PwaOnlyGate>{children}</PwaOnlyGate>
      </body>
    </html>
  );
}

