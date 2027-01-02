import type { Metadata } from "next";
import "./globals.css";
import { TawkTo } from "@/components/tawk-to";
import { GoogleTranslate } from "@/components/google-translate";

export const metadata: Metadata = {
  title: "Qfstier-4bwallet | Sovereign Digital Asset Security",
  description:
    "Explore QFS, a quantum-resilient financial ecosystem for digital asset security and cross-ledger messaging.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-96x96.png", type: "image/png", sizes: "96x96" },
      { url: "/brand-logo.svg", type: "image/svg+xml" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>
        {children}
        <TawkTo />
        <GoogleTranslate />
      </body>
    </html>
  );
}
