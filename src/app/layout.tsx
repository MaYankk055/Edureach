import type { Metadata, Viewport } from "next";
// Self-hosted fonts (SIL OFL). Only the weights we use; unicode-range keeps
// each script's files from loading unless that script is on the page.
import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/700.css";
import "@fontsource/baloo-2/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "EduReach AI",
  description: "Free AI-powered learning for Grades 1–12 in Indian languages. Works offline.",
  icons: { icon: "/brand/logo-mark.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0B6B66",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
