import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "About",
  description: `What ${siteConfig.name} is and why it exists.`,
};

export default function AboutPage() {
  const { url, sponsorUrl, repo } = siteConfig.github;

  return (
    <main className="min-h-screen">
      <SiteHeader />

      <section className="relative z-10 border-t border-line">
        <div className="mx-auto max-w-page px-6 py-20 sm:py-24">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-amber">
            about
          </p>
          <h1 className="mt-4 max-w-2xl font-display text-4xl font-semibold leading-[1.1] text-paper sm:text-5xl">
            A reverse proxy that configures itself
          </h1>

          <div className="mt-6 max-w-xl space-y-5 text-base leading-relaxed text-mist">
            <p>
              {siteConfig.name} is an open-source UI for managing a{" "}
              <span className="text-paper">Caddy</span> (and nginx) reverse
              proxy. Define your upstreams, domains and reusable templates in a
              dashboard; it generates a valid config and pushes it to your
              server — automatic TLS and health checks included, no hand-edited
              config files or renewal cron jobs.
            </p>
            <p>
              It started as a way to stop yak-shaving reverse-proxy config by
              hand and grew into a small, focused tool anyone can self-host. The
              whole thing is free and the source is public — contributions,
              issues and ideas are welcome.
            </p>
          </div>

          <div className="mt-10 flex flex-wrap gap-3">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-md bg-amber px-5 py-2.5 text-sm font-semibold text-ink transition-opacity hover:opacity-90"
            >
              View on GitHub
            </a>
            <a
              href={sponsorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-md border border-line px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
            >
              Sponsor rmamba
            </a>
            <Link
              href="/docs"
              className="inline-flex items-center rounded-md border border-line px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
            >
              Read the docs
            </Link>
          </div>

          <p className="mt-6 font-mono text-xs text-mist">{repo}</p>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
