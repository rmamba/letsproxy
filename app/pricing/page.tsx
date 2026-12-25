import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { GitHubMark } from "@/components/github-mark";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: `Pricing — ${siteConfig.name}`,
  description: `${siteConfig.name} is free and open source. Self-host it at no cost; support the project on GitHub if it's useful to you.`,
};

export default function PricingPage() {
  const { url, sponsorUrl, repo } = siteConfig.github;

  return (
    <main className="min-h-screen">
      <SiteHeader />

      <section className="relative z-10 border-t border-line">
        <div className="mx-auto max-w-page px-6 py-20 sm:py-24">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-amber">
            pricing
          </p>
          <h1 className="mt-4 max-w-2xl font-display text-4xl font-semibold leading-[1.1] text-paper sm:text-5xl">
            Free to run. Yours to keep.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-mist">
            {siteConfig.name} is open source. There are no plans, seats, or
            usage limits — self-host it and use every feature at no cost,
            forever. If it saves you some yak-shaving and you&apos;d like to
            give back, the project runs on GitHub stars and sponsorships.
          </p>

          <div className="mt-12 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-[1.1fr_1fr]">
            {/* Self-hosted — $0 */}
            <div className="bg-ink p-8">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
                Self-hosted
              </h2>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="font-display text-5xl font-semibold text-paper">
                  $0
                </span>
                <span className="text-sm text-mist">/ forever</span>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-mist">
                The whole thing. Run it in Docker or on bare metal and point it
                at your own Caddy server.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-paper">
                {[
                  "Unlimited upstreams, websites & templates",
                  "Generate Caddyfile / nginx config",
                  "Push config over the Caddy admin API or a webhook",
                  "API-key config endpoint, SSRF guard & rate limiting",
                  "Google OAuth login, server-side token storage",
                ].map((item) => (
                  <li key={item} className="flex gap-3">
                    <span aria-hidden className="mt-[2px] text-amber">
                      ✓
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <a
                href={siteConfig.hero.primaryCta.href}
                className="mt-8 inline-flex items-center rounded-md bg-amber px-5 py-2.5 text-sm font-semibold text-ink transition-opacity hover:opacity-90"
              >
                Get started
              </a>
            </div>

            {/* Support the project */}
            <div className="bg-ink p-8">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
                Support the project
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-mist">
                {siteConfig.name} is built in the open. The best way to help is
                to let others find it and to keep it maintained:
              </p>

              <ul className="mt-6 space-y-5">
                <li>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start gap-3"
                  >
                    <span className="mt-[2px]">
                      <GitHubMark />
                    </span>
                    <span>
                      <span className="block text-sm font-medium text-paper transition-colors group-hover:text-amber">
                        Star it on GitHub
                      </span>
                      <span className="mt-0.5 block text-xs text-mist">
                        A star helps more people find {siteConfig.name}. Free,
                        takes a second.
                      </span>
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    href={sponsorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start gap-3"
                  >
                    <span className="mt-[2px]">
                      <HeartMark />
                    </span>
                    <span>
                      <span className="block text-sm font-medium text-paper transition-colors group-hover:text-amber">
                        Sponsor on GitHub
                      </span>
                      <span className="mt-0.5 block text-xs text-mist">
                        Chip in toward development and hosting if the tool earns
                        its keep for you.
                      </span>
                    </span>
                  </a>
                </li>
              </ul>

              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-md border border-line px-4 py-2 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
                >
                  <GitHubMark size={16} />
                  Star
                </a>
                <a
                  href={sponsorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-md border border-line px-4 py-2 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
                >
                  <HeartMark small />
                  Sponsor
                </a>
              </div>

              <p className="mt-6 font-mono text-xs text-mist">{repo}</p>
            </div>
          </div>

          <p className="mt-10 text-sm text-mist">
            Prefer not to self-host? You can also use the hosted instance at{" "}
            <span className="font-mono text-paper">letspro.xyz</span> — same
            code, same price.
          </p>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

function HeartMark({ small }: { small?: boolean }) {
  const s = small ? 16 : 20;
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      className="shrink-0 text-amber"
    >
      <path d="M12 21s-7.5-4.6-10-9.3C.5 8.4 2 5 5.3 5c2 0 3.4 1.2 4.2 2.4h1C11.3 6.2 12.7 5 14.7 5 18 5 19.5 8.4 22 11.7 19.5 16.4 12 21 12 21z" />
    </svg>
  );
}
