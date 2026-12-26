import type { Metadata, Viewport } from "next";
import { Baloo_2 } from "next/font/google";
import "./globals.css";

// An Indian type family that draws Devanagari and Latin together.
const display = Baloo_2({ subsets: ["devanagari", "latin"], weight: ["700", "800"], variable: "--font-baloo" });

export const metadata: Metadata = {
  title: "Bol Do",
  description: "Talk for about 90 seconds. Get a post you can publish, in your own voice, in ten Indian languages.",
};
export const viewport: Viewport = { themeColor: "#0b0b0f", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={display.variable}>
      <body>{children}</body>
    </html>
  );
}
