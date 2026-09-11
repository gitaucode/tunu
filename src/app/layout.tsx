import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Violet",
  description: "Lesbian dating, made to feel easy.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
