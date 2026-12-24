import type { Metadata } from "next";
import { siteConfig } from "@/lib/site-config";

// Self-hosted fonts (bundled from node_modules) — no build-time fetch from
// Google Fonts, so the Docker build needs no network, and browsers don't call
// Google at runtime either. The families are wired to CSS variables in
// globals.css (--font-display / --font-sans / --font-mono).
import "@fontsource/space-grotesk/latin-500.css";
import "@fontsource/space-grotesk/latin-600.css";
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "@fontsource/jetbrains-mono/latin-600.css";

import "./globals.css";

export const metadata: Metadata = {
  title: `${siteConfig.name} — route any request, skip the config`,
  description: siteConfig.hero.subhead,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
