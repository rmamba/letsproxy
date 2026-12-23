import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { Website } from "@/lib/nginx";
import { ImportWebsites } from "@/components/import-websites";
import { deleteWebsite, toggleWebsite } from "./actions";

export default async function WebsitesPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("websites")
    .select("*")
    .order("server_name", { ascending: true });

  const websites = (data ?? []) as Website[];

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-paper">Websites</h1>
          <p className="mt-1 text-sm text-mist">
            Virtual hosts that proxy a domain to an upstream.
          </p>
        </div>
        <Link
          href="/dashboard/websites/new"
          className="inline-flex shrink-0 items-center rounded-md bg-amber px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5"
        >
          New website
        </Link>
      </div>

      <div className="mb-6">
        <ImportWebsites />
      </div>

      {websites.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-5 py-12 text-center text-sm text-mist">
          No websites yet. Create one to route a domain to an upstream.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {websites.map((w) => (
            <li
              key={w.id}
              className="flex items-center justify-between gap-4 rounded-xl border border-line bg-ink-2/70 px-5 py-4"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <span
                    className={
                      "h-1.5 w-1.5 shrink-0 rounded-full " +
                      (w.enabled ? "bg-teal" : "bg-line")
                    }
                    aria-hidden="true"
                  />
                  <Link
                    href={`/dashboard/websites/${w.id}`}
                    className="truncate font-mono text-sm text-paper hover:text-amber"
                  >
                    {w.server_name}
                  </Link>
                </div>
                <p className="mt-1 truncate pl-4 font-mono text-[12px] text-mist">
                  → {w.backend}
                  {w.aliases.length > 0 && (
                    <span className="text-mist/60">
                      {"  "}+{w.aliases.length} alias
                      {w.aliases.length > 1 ? "es" : ""}
                    </span>
                  )}
                  {!w.enabled && <span className="text-mist/60">  (disabled)</span>}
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
          ))}
        </ul>
      )}
    </div>
  );
}
