import Link from "next/link";
import { RouteFlow } from "@/components/route-flow";
import { siteConfig } from "@/lib/site-config";

export function Hero() {
  const { eyebrow, headline, subhead, primaryCta, secondaryCta } = siteConfig.hero;

  return (
    <section className="relative z-10">
      <div className="mx-auto grid max-w-page items-center gap-12 px-6 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-28">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber">
            {eyebrow}
          </p>
          <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.05] tracking-tight text-paper sm:text-5xl lg:text-6xl">
            {headline}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-mist">
            {subhead}
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              href={primaryCta.href}
              className="inline-flex items-center rounded-md bg-amber px-6 py-3 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5"
            >
              {primaryCta.label}
            </Link>
            <Link
              href={secondaryCta.href}
              className="inline-flex items-center rounded-md border border-line px-6 py-3 text-sm font-medium text-paper transition-colors hover:border-mist"
            >
              {secondaryCta.label}
            </Link>
          </div>
        </div>

        <div className="lg:pl-4">
          <RouteFlow />
        </div>
      </div>
    </section>
  );
}
