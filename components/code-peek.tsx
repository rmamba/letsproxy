import { siteConfig } from "@/lib/site-config";

const toneClass: Record<string, string> = {
  host: "text-amber",
  cmd: "text-paper",
  dim: "text-mist",
  ok: "text-teal",
};

export function CodePeek() {
  const { caption, lines } = siteConfig.snippet;

  return (
    <section className="relative z-10 border-t border-line">
      <div className="mx-auto max-w-page px-6 py-16">
        <div className="mx-auto max-w-2xl">
          <p className="text-center text-sm text-mist">{caption}</p>
          <div className="mt-5 overflow-hidden rounded-xl border border-line bg-ink-2">
            <div className="flex items-center gap-1.5 border-b border-line px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="ml-3 font-mono text-[11px] text-mist">Caddyfile · generated</span>
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed">
              {lines.map((l, i) => (
                <div key={i} className={toneClass[l.tone] ?? "text-paper"}>
                  {l.text}
                </div>
              ))}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
