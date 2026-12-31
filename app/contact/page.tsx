import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Contact",
  description: `Get in touch about ${siteConfig.name}.`,
};

// Change this to your preferred contact address.
const CONTACT_EMAIL = "hello@letspro.xyz";

export default function ContactPage() {
  const { url } = siteConfig.github;

  return (
    <main className="min-h-screen">
      <SiteHeader />

      <section className="relative z-10 border-t border-line">
        <div className="mx-auto max-w-page px-6 py-20 sm:py-24">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-amber">
            contact
          </p>
          <h1 className="mt-4 max-w-2xl font-display text-4xl font-semibold leading-[1.1] text-paper sm:text-5xl">
            Get in touch
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-mist">
            Questions, bugs, or ideas for {siteConfig.name}? The fastest way to
            reach us is on GitHub — or send an email and we&apos;ll get back to
            you.
          </p>

          <div className="mt-10 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2">
            <a
              href={`${url}/issues`}
              target="_blank"
              rel="noopener noreferrer"
              className="group bg-ink-2 p-7 transition-colors hover:bg-ink-3"
            >
              <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
                Bugs &amp; feature requests
              </h2>
              <p className="mt-3 font-display text-lg font-semibold text-paper transition-colors group-hover:text-amber">
                Open a GitHub issue →
              </p>
              <p className="mt-2 text-sm leading-relaxed text-mist">
                Report a bug or request a feature in the public tracker. Please
                include your setup and steps to reproduce.
              </p>
            </a>

            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="group bg-ink-2 p-7 transition-colors hover:bg-ink-3"
            >
              <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
                Email
              </h2>
              <p className="mt-3 font-display text-lg font-semibold text-paper transition-colors group-hover:text-amber">
                {CONTACT_EMAIL}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-mist">
                For anything that doesn&apos;t fit an issue — questions,
                feedback, or a quick hello.
              </p>
            </a>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
