import type { Metadata } from "next";
import { siteConfig } from "@/lib/site-config";
import { gaMeasurementId, gaTrackDashboard, siteUrl } from "@/lib/env";
import { Analytics } from "@/components/analytics";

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

// Read at request time so metadata uses the real public origin (SITE_URL),
// not the container's internal address.
export function generateMetadata(): Metadata {
  const base = siteUrl();
  const title = `${siteConfig.name} — route any request, skip the config`;
  const description = siteConfig.hero.subhead;
  return {
    metadataBase: new URL(base),
    title: {
      default: title,
      template: `%s · ${siteConfig.name}`,
    },
    description,
    applicationName: siteConfig.name,
    keywords: [
      "reverse proxy",
      "Caddy",
      "nginx",
      "automatic TLS",
      "HTTPS",
      "reverse proxy UI",
      "self-hosted",
      "domains",
      "upstreams",
      "Let's Proxy",
    ],
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: siteConfig.name,
      url: base,
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large" },
    },
    icons: { icon: "/icon.svg" },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Read at request time; when unset, GA is simply not rendered.
  const gaId = gaMeasurementId();

  return (
    <html lang="en">
      <body>
        {children}
        {gaId && (
          <Analytics gaId={gaId} trackDashboard={gaTrackDashboard()} />
        )}
      </body>
    </html>
  );
}
