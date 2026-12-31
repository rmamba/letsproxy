import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl().replace(/\/$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Keep app/auth/API surfaces out of search indexes.
      disallow: ["/dashboard", "/auth", "/api", "/login"],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
