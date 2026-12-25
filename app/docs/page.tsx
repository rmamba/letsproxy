import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { GitHubMark } from "@/components/github-mark";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: `Docs — ${siteConfig.name}`,
  description: `How ${siteConfig.name} works, and where to find detailed setup instructions.`,
};

const steps = [
  {
    n: "01",
    title: "Define upstreams",
    body: "Register the services behind your proxy — a name and a server address (host:port) for each. These become the backends your routes point at.",
  },
  {
    n: "02",
    title: "Add websites",
    body: "Map a domain to an upstream and set the usual reverse-proxy options: TLS, timeouts, body size, headers, websockets. Reusable templates let you share common settings across sites and override per-site.",
  },
  {
    n: "03",
    title: "Generate config",
    body: "Let's Proxy turns your definitions into a valid Caddyfile (or nginx config) on the fly. Review it, diff it against what's live, and copy it out whenever you like.",
  },
  {
    n: "04",
    title: "Push to your server",
    body: "Connect a Caddy admin API, post to a webhook, or pull the config from an API-key-protected endpoint. Private IP ranges are blocked by default; outbound calls are rate-limited and time out safely.",
  },
];

export default function DocsPage() {
  const { url, sponsorUrl, repo } = siteConfig.github;

  return (
    <main className="min-h-screen">
      <SiteHeader />

      <section className="relative z-10 border-t border-line">
        <div className="mx-auto max-w-page px-6 py-20 sm:py-24">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-amber">
            docs
          </p>
          <h1 className="mt-4 max-w-2xl font-display text-4xl font-semibold leading-[1.1] text-paper sm:text-5xl">
            How it works
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-mist">
            {siteConfig.name} is a UI for your reverse proxy. You describe your
            services and domains once; it generates the config and pushes it to
            your Caddy (or nginx) server. Everything runs server-side — your
            tokens and secrets never reach the browser.
          </p>

          {/* How it works — four steps */}
          <ol className="mt-12 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2">
            {steps.map((s) => (
              <li key={s.n} className="bg-ink p-7">
                <span className="font-mono text-xs text-amber">{s.n}</span>
                <h2 className="mt-3 font-display text-lg font-semibold text-paper">
                  {s.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-mist">
                  {s.body}
                </p>
              </li>
            ))}
          </ol>

          {/* Detailed instructions / support → GitHub */}
          <div className="mt-10 rounded-lg border border-line bg-ink-2 p-8">
            <div className="flex items-start gap-4">
              <span className="mt-[2px]">
                <GitHubMark size={28} />
              </span>
              <div>
                <h2 className="font-display text-xl font-semibold text-paper">
                  Full setup instructions on GitHub
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist">
                  Deploying with Docker or on bare-metal Ubuntu, environment
                  variables, Supabase migrations, OAuth and the config API are
                  all documented in the repository&apos;s README,{" "}
                  <span className="font-mono text-paper">SETUP.md</span> and{" "}
                  <span className="font-mono text-paper">UBUNTU.md</span>. It&apos;s
                  open source and free — if it&apos;s useful, a star or a
                  sponsorship keeps it going.
                </p>

                <div className="mt-6 flex flex-wrap gap-3">
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-md bg-amber px-5 py-2.5 text-sm font-semibold text-ink transition-opacity hover:opacity-90"
                  >
                    <GitHubMark size={16} className="shrink-0 text-ink" />
                    Read the docs on GitHub
                  </a>
                  <a
                    href={sponsorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-md border border-line px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
                  >
                    Sponsor the project
                  </a>
                </div>

                <p className="mt-5 font-mono text-xs text-mist">{repo}</p>
              </div>
            </div>
          </div>

          <p className="mt-8 text-sm text-mist">
            Ready to try it?{" "}
            <Link
              href={siteConfig.hero.primaryCta.href}
              className="text-amber underline-offset-4 hover:underline"
            >
              Log in
            </Link>{" "}
            and add your first upstream, or see{" "}
            <Link
              href="/pricing"
              className="text-amber underline-offset-4 hover:underline"
            >
              pricing
            </Link>{" "}
            (spoiler: it&apos;s free).
          </p>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
