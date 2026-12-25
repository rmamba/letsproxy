"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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

type Status = "up" | "down" | "unknown";
type Filter = "active" | "disabled" | "all";

const PAGE_SIZE = 10;

export function WebsitesList({ websites }: { websites: Row[] }) {
  const [health, setHealth] = useState<WebsiteHealthResult | null>(null);
  const [filter, setFilter] = useState<Filter>("active");
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState<Row | null>(null);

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

  const loaded = health !== null;
  const statuses = health?.connected ? health.statuses : null;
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

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line bg-ink-2/50 text-[11px] uppercase tracking-[0.12em] text-mist">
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
                const status: Status | "loading" | "nodata" = !w.enabled
                  ? "nodata"
                  : !loaded
                    ? "loading"
                    : statuses?.[w.id] ?? "nodata";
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

      {loaded && health?.connected && (
        <p className="mt-4 text-[11px] leading-relaxed text-mist/70">
          <span className="mr-1 inline-block h-2 w-2 translate-y-[1px] rounded-full bg-teal align-baseline" />
          healthy
          <span className="ml-3 mr-1 inline-block h-2 w-2 translate-y-[1px] rounded-full bg-red-500 align-baseline" />
          backend failing
          <span className="ml-3 mr-1 inline-block h-2 w-2 translate-y-[1px] rounded-full bg-amber/70 align-baseline" />
          no data yet — status is read live from Caddy, which only tracks
          backend failures once you&apos;ve pushed a config.
        </p>
      )}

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

// Only "up" is ever green. Anything we can't confirm (disabled, loading, no
// data from Caddy, unreachable) is a neutral dot — never green — so a down
// backend can't masquerade as healthy.
function StatusDot({ status }: { status: Status | "loading" | "nodata" }) {
  if (status === "down") {
    return (
      <span
        title="Backend unreachable — Caddy is seeing failed requests to it"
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
        title="Backend healthy — no failed requests reported by Caddy"
        aria-label="Backend healthy"
        className="h-2.5 w-2.5 shrink-0 rounded-full bg-teal shadow-[0_0_0_3px_rgba(79,209,197,0.15)]"
      />
    );
  }

  if (status === "unknown") {
    return (
      <span
        title="No status from Caddy — this backend isn't in the live config, or no request has hit it yet. Push your config so health tracking is active."
        aria-label="Status unknown"
        className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber/70 ring-1 ring-amber/40"
      />
    );
  }

  if (status === "nodata") {
    return (
      <span
        title="Status unavailable"
        aria-label="Status unavailable"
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
