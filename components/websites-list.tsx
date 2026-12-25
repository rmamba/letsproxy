"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  getWebsiteHealth,
  type WebsiteHealthResult,
} from "@/app/dashboard/settings/actions";
import { deleteWebsite, toggleWebsite } from "@/app/dashboard/websites/actions";

type Row = {
  id: string;
  server_name: string;
  backend: string;
  aliases: string[];
  enabled: boolean;
};

type Status = "up" | "down" | "unknown";

export function WebsitesList({ websites }: { websites: Row[] }) {
  const [health, setHealth] = useState<WebsiteHealthResult | null>(null);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const h = await getWebsiteHealth();
        if (active) setHealth(h);
      } catch {
        /* transient — keep last known state */
      }
    };
    poll();
    const t = setInterval(poll, 20000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  const statuses = health?.connected ? health.statuses : null;
  const noConnection =
    health?.connected === false && health.reason === "no-connection";
  const unreachable =
    health?.connected === false && health.reason === "unreachable";

  return (
    <>
      {noConnection && (
        <p className="mb-4 rounded-lg border border-line bg-ink-2/60 px-4 py-2.5 text-xs text-mist">
          Connect a Caddy server in{" "}
          <Link href="/dashboard/settings" className="text-amber hover:underline">
            Settings
          </Link>{" "}
          to see live backend status.
        </p>
      )}
      {unreachable && (
        <p className="mb-4 rounded-lg border border-line bg-ink-2/60 px-4 py-2.5 text-xs text-amber-soft">
          Couldn&apos;t reach the Caddy admin API — status may be stale.
        </p>
      )}

      <ul className="space-y-2.5">
        {websites.map((w) => {
          const status: Status | undefined = w.enabled
            ? statuses?.[w.id]
            : undefined;
          return (
            <li
              key={w.id}
              className="flex items-center justify-between gap-4 rounded-xl border border-line bg-ink-2/70 px-5 py-4"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <StatusDot enabled={w.enabled} status={status} />
                  <Link
                    href={`/dashboard/websites/${w.id}`}
                    className="truncate font-mono text-sm text-paper hover:text-amber"
                  >
                    {w.server_name}
                  </Link>
                  {status === "down" && (
                    <span className="shrink-0 rounded-full bg-red-500/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-red-400">
                      backend down
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate pl-4 font-mono text-[12px] text-mist">
                  → {w.backend}
                  {w.aliases.length > 0 && (
                    <span className="text-mist/60">
                      {"  "}+{w.aliases.length} alias
                      {w.aliases.length > 1 ? "es" : ""}
                    </span>
                  )}
                  {!w.enabled && (
                    <span className="text-mist/60">  (disabled)</span>
                  )}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <form action={toggleWebsite}>
                  <input type="hidden" name="id" value={w.id} />
                  <input
                    type="hidden"
                    name="enabled"
                    value={(!w.enabled).toString()}
                  />
                  <button
                    type="submit"
                    className="font-mono text-[11px] uppercase tracking-[0.15em] text-mist transition-colors hover:text-paper"
                  >
                    {w.enabled ? "Disable" : "Enable"}
                  </button>
                </form>
                <Link
                  href={`/dashboard/websites/${w.id}`}
                  className="font-mono text-[11px] uppercase tracking-[0.15em] text-mist transition-colors hover:text-amber"
                >
                  Edit
                </Link>
                <form action={deleteWebsite}>
                  <input type="hidden" name="id" value={w.id} />
                  <button
                    type="submit"
                    className="font-mono text-[11px] uppercase tracking-[0.15em] text-mist transition-colors hover:text-amber-soft"
                  >
                    Delete
                  </button>
                </form>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function StatusDot({
  enabled,
  status,
}: {
  enabled: boolean;
  status?: Status;
}) {
  if (!enabled) {
    return (
      <span
        title="Disabled"
        aria-label="Disabled"
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-line"
      />
    );
  }

  if (status === "down") {
    return (
      <span
        title="Backend unreachable — Caddy reports failing requests"
        aria-label="Backend down"
        className="relative flex h-2 w-2 shrink-0"
      >
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
      </span>
    );
  }

  if (status === "unknown") {
    return (
      <span
        title="No status from Caddy yet — not in the live config, or no traffic has hit it"
        aria-label="Status unknown"
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber/50"
      />
    );
  }

  // "up", or status not loaded yet / no connection — show the healthy/enabled dot.
  return (
    <span
      title={status === "up" ? "Backend healthy" : "Enabled"}
      aria-label={status === "up" ? "Backend healthy" : "Enabled"}
      className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal"
    />
  );
}
