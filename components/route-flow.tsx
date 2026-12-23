import { siteConfig } from "@/lib/site-config";

export function RouteFlow() {
  const { from, node, to } = siteConfig.route;

  return (
    <div className="rounded-xl border border-line bg-ink-2/70 p-5 backdrop-blur-sm sm:p-6">
      <div className="mb-4 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
        <span className="h-1.5 w-1.5 rounded-full bg-teal" />
        live route
      </div>

      {/* endpoints */}
      <div className="flex items-center justify-between gap-3 font-mono text-[13px]">
        <span className="truncate text-mist">{from}</span>
        <span className="relay-node inline-flex shrink-0 items-center gap-2 rounded-md border border-line bg-ink-3 px-3 py-1.5 text-amber">
          <span className="h-1.5 w-1.5 rounded-full bg-amber" />
          {node}
        </span>
        <span className="truncate text-right text-mist">{to}</span>
      </div>

      {/* the wire, with a pulse traveling across it */}
      <div className="relative mt-4 h-px w-full bg-line">
        <span className="route-pulse absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber shadow-[0_0_12px_2px_rgba(255,176,32,0.7)]" />
      </div>

      <div className="mt-3 flex justify-between font-mono text-[11px] text-mist/70">
        <span>client</span>
        <span>proxy · TLS</span>
        <span>upstream</span>
      </div>
    </div>
  );
}
