import Link from "next/link";
import { Logo } from "@/components/logo";
import { siteConfig } from "@/lib/site-config";
import { gaMeasurementId } from "@/lib/env";
import { CookieSettingsLink } from "@/components/cookie-settings-link";

export function SiteFooter() {
  return (
    <footer className="relative z-10 border-t border-line">
      <div className="mx-auto grid max-w-page gap-10 px-6 py-14 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-mist">{siteConfig.footer.tagline}</p>
          <Link
            href={siteConfig.hero.primaryCta.href}
            className="mt-5 inline-flex items-center rounded-md border border-line px-4 py-2 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
          >
            Log in
          </Link>
        </div>

        {siteConfig.footer.columns.map((col) => (
          <div key={col.heading}>
            <h4 className="font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
              {col.heading}
            </h4>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((link) => {
                const external = "external" in link && link.external;
                return (
                  <li key={link.href}>
                    {external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-mist transition-colors hover:text-paper"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        href={link.href}
                        className="text-sm text-mist transition-colors hover:text-paper"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="mx-auto max-w-page px-6 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 font-mono text-xs text-mist">
          <span>
            © {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
          </span>
          {gaMeasurementId() && <CookieSettingsLink />}
        </div>
      </div>
    </footer>
  );
}
