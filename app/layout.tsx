import type { Metadata, Viewport } from "next";
import { Baloo_2 } from "next/font/google";
import "./globals.css";

// An Indian type family that draws Devanagari and Latin together.
const display = Baloo_2({ subsets: ["devanagari", "latin"], weight: ["700", "800"], variable: "--font-baloo" });

export const metadata: Metadata = {
  metadataBase: new URL("https://bol-do-one.vercel.app"),
  title: "Bol Do: talk for 90 seconds, get a post",
  description: "Speak in any of ten Indian languages. Get a post for LinkedIn or X where every line is something you really said. Built on Sarvam.",
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#0b0b0f", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={display.variable}>
      <body>{children}</body>
    </html>
  );
}
