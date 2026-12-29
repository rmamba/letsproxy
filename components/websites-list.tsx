"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  getWebsiteHealth,
  type WebsiteHealthResult,
} from "@/app/dashboard/settings/actions";
import { deleteWebsite, toggleWebsite } from "@/app/dashboard/websites/actions";
import { GlobeIcon, PencilIcon, PowerIcon, TrashIcon } from "@/components/icons";

type Row = {
  id: string;
  server_name: string;
  backend: string;
  aliases: string[];
  enabled: boolean;
};

// What we show per row. Optimistic: an enabled site is "up" (green) unless
// Caddy is actively reporting failures for its backend, in which case "down"
// (red). "down" is held for a cool-off window so it doesn't flicker back to
// green when Caddy's fails counter decays between failed requests.
type Display = "up" | "down" | "disabled" | "loading";
type Filter = "active" | "disabled" | "all";

const PAGE_SIZE = 10;
const DOWN_STICKY_MS = 90_000;

export function WebsitesList({ websites }: { websites: Row[] }) {
  const [health, setHealth] = useState<WebsiteHealthResult | null>(null);
  const [filter, setFilter] = useState<Filter>("active");
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState<Row | null>(null);
  // website id -> last time Caddy reported it failing
  const [downAt, setDownAt] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const h = await getWebsiteHealth();
        if (!active) return;
        setHealth(h);
        if (h.connected) {
          const now = Date.now();
          setDownAt((prev) => {
            const next = { ...prev };
            for (const [id, st] of Object.entries(h.statuses)) {
              if (st === "down") next[id] = now;
            }
            return next;
          });
        }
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

  const loaded = health !== null;
  const statuses = health?.connected ? health.statuses : null;
  const pool = health?.connected ? health.pool : null;

  function displayStatus(w: Row): Display {
    if (!w.enabled) return "disabled";
    if (!loaded) return "loading";
    const recentlyDown = (downAt[w.id] ?? 0) > Date.now() - DOWN_STICKY_MS;
    if (recentlyDown || statuses?.[w.id] === "down") return "down";
    return "up";
  }
  const noConnection =
    health?.connected === false && health.reason === "no-connection";
  const unreachable =
    health?.connected === false && health.reason === "unreachable";
  const serviceMissing =
    health?.connected === false && health.reason === "service";

  const activeCount = useMemo(
    () => websites.filter((w) => w.enabled).length,
    [websites],
  );
  const disabledCount = websites.length - activeCount;

  // Active first, then disabled; each already alphabetical from the server.
  const filtered = useMemo(() => {
    const enabled = websites.filter((w) => w.enabled);
    const disabled = websites.filter((w) => !w.enabled);
    if (filter === "active") return enabled;
    if (filter === "disabled") return disabled;
    return [...enabled, ...disabled];
  }, [websites, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const start = (current - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(start, start + PAGE_SIZE);

  function changeFilter(f: Filter) {
    setFilter(f);
    setPage(1);
  }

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
          Couldn&apos;t reach the Caddy admin API — status unavailable.
          {health?.connected === false && health.message
            ? ` (${health.message})`
            : ""}
        </p>
      )}
      {serviceMissing && (
        <p className="mb-4 rounded-lg border border-line bg-ink-2/60 px-4 py-2.5 text-xs text-amber-soft">
          Status storage isn&apos;t configured on the server (service role key).
        </p>
      )}

      {/* Filter tabs */}
      <div className="mb-4 inline-flex rounded-lg border border-line bg-ink-2/60 p-0.5 text-xs font-medium">
        <FilterTab label="Active" count={activeCount} active={filter === "active"} onClick={() => changeFilter("active")} />
        <FilterTab label="Disabled" count={disabledCount} active={filter === "disabled"} onClick={() => changeFilter("disabled")} />
        <FilterTab label="All" count={websites.length} active={filter === "all"} onClick={() => changeFilter("all")} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-line/60 bg-ink-2">
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line/60 bg-ink-2/50 text-[11px] uppercase tracking-[0.12em] text-mist">
              <th className="w-8 py-2.5 pl-4" />
              <th className="py-2.5 pr-4 font-medium">Domain</th>
              <th className="py-2.5 pr-4 font-medium">Backend</th>
              <th className="py-2.5 pr-4 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-mist">
                  No {filter === "all" ? "" : filter} websites.
                </td>
              </tr>
            ) : (
              pageRows.map((w) => {
                const status = displayStatus(w);
                return (
                  <tr
                    key={w.id}
                    className="border-b border-line/60 last:border-0 hover:bg-ink-2/40"
                  >
                    <td className="py-3 pl-4 align-middle">
                      <StatusDot status={status} />
                    </td>
                    <td className="py-3 pr-4 align-middle">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/dashboard/websites/${w.id}`}
                          className="font-mono text-sm text-paper hover:text-amber"
                        >
                          {w.server_name}
                        </Link>
                        <a
                          href={`https://${w.server_name}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Open https://${w.server_name} in a new tab`}
                          aria-label={`Open ${w.server_name} in a new tab`}
                          className="shrink-0 text-mist transition-colors hover:text-amber"
                        >
                          <GlobeIcon size={14} />
                        </a>
                        {status === "down" && (
                          <span className="shrink-0 rounded-full bg-red-500/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-red-400">
                            down
                          </span>
                        )}
                        {!w.enabled && (
                          <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-mist/60">
                            disabled
                          </span>
                        )}
                      </div>
                      {w.aliases.length > 0 && (
                        <p className="mt-0.5 font-mono text-[11px] text-mist/60">
                          +{w.aliases.length} alias{w.aliases.length > 1 ? "es" : ""}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 align-middle font-mono text-[12px] text-mist">
                      → {w.backend}
                    </td>
                    <td className="py-3 pr-4 align-middle">
                      <div className="flex items-center justify-end gap-1">
                        <form action={toggleWebsite}>
                          <input type="hidden" name="id" value={w.id} />
                          <input
                            type="hidden"
                            name="enabled"
                            value={(!w.enabled).toString()}
                          />
                          <button
                            type="submit"
                            title={w.enabled ? "Disable" : "Enable"}
                            aria-label={w.enabled ? "Disable website" : "Enable website"}
                            className={
                              "rounded-md p-2 transition-colors hover:bg-ink " +
                              (w.enabled
                                ? "text-teal hover:text-teal"
                                : "text-mist/50 hover:text-paper")
                            }
                          >
                            <PowerIcon size={16} />
                          </button>
                        </form>
                        <Link
                          href={`/dashboard/websites/${w.id}`}
                          title="Edit"
                          aria-label="Edit website"
                          className="rounded-md p-2 text-mist transition-colors hover:bg-ink hover:text-amber"
                        >
                          <PencilIcon size={16} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setConfirm(w)}
                          title="Delete"
                          aria-label="Delete website"
                          className="rounded-md p-2 text-mist transition-colors hover:bg-ink hover:text-red-400"
                        >
                          <TrashIcon size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {filtered.length > PAGE_SIZE && (
        <div className="mt-4 flex items-center justify-between text-xs text-mist">
          <span>
            {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} of{" "}
            {filtered.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={current <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-line px-3 py-1.5 transition-colors enabled:hover:border-amber enabled:hover:text-amber disabled:opacity-40"
            >
              Prev
            </button>
            <span className="font-mono">
              {current} / {totalPages}
            </span>
            <button
              type="button"
              disabled={current >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-md border border-line px-3 py-1.5 transition-colors enabled:hover:border-amber enabled:hover:text-amber disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      <div className="mt-4 space-y-2">
        <p className="text-[11px] leading-relaxed text-mist/70">
          <span className="mr-1 inline-block h-2 w-2 translate-y-[1px] rounded-full bg-teal align-baseline" />
          enabled
          <span className="ml-3 mr-1 inline-block h-2 w-2 translate-y-[1px] rounded-full bg-red-500 align-baseline" />
          backend failing
          <span className="ml-3 mr-1 inline-block h-2 w-2 translate-y-[1px] rounded-full bg-mist/40 align-baseline" />
          disabled — failures are read live from Caddy and held ~90s so a dead
          backend stays red between requests.
        </p>

        {pool && (
          <details className="text-[11px] text-mist/60">
            <summary className="cursor-pointer hover:text-mist">
              Caddy live upstream pool ({pool.length})
            </summary>
            {pool.length === 0 ? (
              <p className="mt-1.5 pl-3">
                Caddy reports no upstreams — push your config so its live
                config matches what&apos;s defined here.
              </p>
            ) : (
              <ul className="mt-1.5 space-y-0.5 pl-3 font-mono">
                {pool.map((u) => (
                  <li key={u.address}>
                    {u.address}
                    <span className={u.fails > 0 ? "text-red-400" : "text-mist/40"}>
                      {"  "}fails={u.fails}
                    </span>
                    <span className="text-mist/40">{"  "}inflight={u.requests}</span>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}
      </div>

      {confirm && (
        <DeleteConfirm website={confirm} onClose={() => setConfirm(null)} />
      )}
    </>
  );
}

function FilterTab({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        "rounded-[7px] px-3 py-1.5 transition-colors " +
        (active ? "bg-amber text-ink" : "text-mist hover:text-paper")
      }
    >
      {label}
      <span className={active ? "ml-1.5 text-ink/60" : "ml-1.5 text-mist/50"}>
        {count}
      </span>
    </button>
  );
}

function DeleteConfirm({
  website,
  onClose,
}: {
  website: Row;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-line bg-ink-2 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="delete-title" className="font-display text-lg font-semibold text-paper">
          Delete this website?
        </h2>
        <p className="mt-2 text-sm text-mist">
          <span className="font-mono text-paper">{website.server_name}</span> will
          be permanently removed and dropped from the generated config on the
          next push. This can&apos;t be undone.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-line px-4 py-2 text-sm font-medium text-paper transition-colors hover:border-mist"
          >
            Cancel
          </button>
          <form action={deleteWebsite} onSubmit={onClose}>
            <input type="hidden" name="id" value={website.id} />
            <DeleteSubmit />
          </form>
        </div>
      </div>
    </div>
  );
}

function DeleteSubmit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-md bg-red-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-600 disabled:opacity-60"
    >
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}

function StatusDot({ status }: { status: Display }) {
  if (status === "down") {
    return (
      <span
        title="Backend failing — Caddy is reporting failed requests to it"
        aria-label="Backend down"
        className="relative flex h-2.5 w-2.5 shrink-0"
      >
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
      </span>
    );
  }

  if (status === "up") {
    return (
      <span
        title="Enabled — no failures reported by Caddy"
        aria-label="Up"
        className="h-2.5 w-2.5 shrink-0 rounded-full bg-teal shadow-[0_0_0_3px_rgba(79,209,197,0.15)]"
      />
    );
  }

  if (status === "disabled") {
    return (
      <span
        title="Disabled"
        aria-label="Disabled"
        className="h-2.5 w-2.5 shrink-0 rounded-full bg-mist/40"
      />
    );
  }

  // loading
  return (
    <span
      title="Checking status…"
      aria-label="Checking status"
      className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-mist/50"
    />
  );
}
