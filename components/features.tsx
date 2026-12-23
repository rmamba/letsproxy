import { siteConfig } from "@/lib/site-config";

export function Features() {
  return (
    <section className="relative z-10 border-t border-line">
      <div className="mx-auto grid max-w-page gap-px overflow-hidden px-6 py-16 sm:grid-cols-3 sm:gap-0">
        {siteConfig.features.map((f, i) => (
          <div
            key={f.title}
            className={`px-0 py-6 sm:px-8 ${i > 0 ? "sm:border-l sm:border-line" : ""}`}
          >
            <div className="mb-4 flex items-center gap-2" aria-hidden="true">
              <span className="h-2 w-2 rounded-full border border-amber" />
              <span className="h-px w-6 bg-line" />
            </div>
            <h3 className="font-display text-lg font-semibold text-paper">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-mist">{f.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
