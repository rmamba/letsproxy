import { siteConfig } from "@/lib/site-config";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width="22"
        height="22"
        viewBox="0 0 22 22"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* incoming + outgoing hops through a central relay node */}
        <path d="M1 11h6M15 11h6" stroke="rgb(var(--mist))" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="11" cy="11" r="4.25" stroke="rgb(var(--amber))" strokeWidth="1.5" />
        <circle cx="11" cy="11" r="1.5" fill="rgb(var(--amber))" />
      </svg>
      <span className="font-display text-[15px] font-semibold tracking-tight text-paper">
        {siteConfig.name}
      </span>
    </span>
  );
}
