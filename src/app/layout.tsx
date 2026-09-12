import type { Metadata } from "next";
import { BRAND_NAME, BRAND_URL } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(BRAND_URL),
  title: `${BRAND_NAME} | Lesbian dating, made to feel easy`,
  description: "Lesbian dating, made to feel easy.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
