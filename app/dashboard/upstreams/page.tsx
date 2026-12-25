import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  renderNginxConfig,
  type UpstreamWithServers,
  type UpstreamServer,
} from "@/lib/nginx";
import { CreateUpstreamForm } from "@/components/create-upstream-form";
import { ImportUpstreams } from "@/components/import-upstreams";
import { AddServerForm } from "@/components/add-server-form";
import { CopyButton } from "@/components/copy-button";
import { deleteServer, deleteUpstream } from "../actions";

export default async function UpstreamsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data } = await supabase
    .from("upstreams")
    .select("*, upstream_servers(*)")
    .order("name", { ascending: true })
    .order("created_at", { referencedTable: "upstream_servers", ascending: true });

  const upstreams: UpstreamWithServers[] = (data ?? []).map((u) => {
    const { upstream_servers, ...rest } = u as typeof u & {
      upstream_servers: UpstreamServer[];
    };
    return { ...rest, servers: upstream_servers ?? [] } as UpstreamWithServers;
  });

  // Which websites reference each upstream (by name) — as a main backend or in
  // an extra location. Used to show links and to guard deletion.
  const { data: siteData } = await supabase
    .from("websites")
    .select("id, server_name, backend, extra_locations");
  type SiteRef = {
    id: string;
    server_name: string;
    backend: string;
    extra_locations: { backend?: string }[] | null;
  };
  const websites = (siteData ?? []) as SiteRef[];
  const linkedWebsites = (name: string) =>
    websites.filter(
      (w) =>
        w.backend === name ||
        (w.extra_locations ?? []).some((l) => l.backend === name),
    );

  const nginxConfig = renderNginxConfig(upstreams);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-paper">Upstreams</h1>
        <p className="mt-1 text-sm text-mist">
          Named groups of backend servers that websites proxy to.
        </p>
      </div>

      <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr]">
        <section>
          <div className="rounded-xl border border-line bg-ink-2/70 p-5">
            <h2 className="font-display text-sm font-semibold text-paper">
              New upstream
            </h2>
            <div className="mt-4">
              <CreateUpstreamForm />
            </div>
          </div>

          <div className="mt-4">
            <ImportUpstreams />
          </div>

          <div className="mt-6 space-y-5">
            {upstreams.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-5 py-10 text-center text-sm text-mist">
                No upstreams yet. Create one above to get started.
              </p>
            ) : (
              upstreams.map((u) => {
                const used = linkedWebsites(u.name);
                return (
                <div
                  key={u.id}
                  className="rounded-xl border border-line bg-ink-2/70 p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-mono text-sm font-semibold text-amber">
                      {u.name}
                    </h3>
                    {used.length > 0 ? (
                      <span
                        title={`In use by ${used.length} website${used.length > 1 ? "s" : ""} — detach them before deleting`}
                        className="cursor-not-allowed font-mono text-[11px] uppercase tracking-[0.15em] text-mist/30"
                      >
                        Remove
                      </span>
                    ) : (
                      <form action={deleteUpstream}>
                        <input type="hidden" name="id" value={u.id} />
                        <button
                          type="submit"
                          className="font-mono text-[11px] uppercase tracking-[0.15em] text-mist transition-colors hover:text-amber-soft"
                        >
                          Remove
                        </button>
                      </form>
                    )}
                  </div>

                  <div className="mt-2">
                    {used.length === 0 ? (
                      <p className="font-mono text-[11px] text-mist/50">
                        Not used by any website
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] text-mist/60">
                          Used by:
                        </span>
                        {used.map((w) => (
                          <Link
                            key={w.id}
                            href={`/dashboard/websites/${w.id}`}
                            className="rounded-full border border-line bg-ink-3 px-2 py-0.5 font-mono text-[11px] text-paper transition-colors hover:border-amber hover:text-amber"
                          >
                            {w.server_name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  {u.servers.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {u.servers.map((s) => (
                        <li
                          key={s.id}
                          className="flex items-center justify-between gap-3 rounded-md border border-line bg-ink-3 px-3 py-2"
                        >
                          <span className="font-mono text-[13px] text-paper">
                            {s.address}
                            {s.weight ? (
                              <span className="text-mist">
                                {"  "}weight={s.weight}
                              </span>
                            ) : null}
                          </span>
                          <form action={deleteServer}>
                            <input type="hidden" name="id" value={s.id} />
                            <button
                              type="submit"
                              aria-label={`Remove ${s.address}`}
                              className="text-mist transition-colors hover:text-amber-soft"
                            >
                              ✕
                            </button>
                          </form>
                        </li>
                      ))}
                    </ul>
                  )}

                  <AddServerForm upstreamId={u.id} />
                </div>
                );
              })
            )}
          </div>
        </section>

        <section className="lg:sticky lg:top-8 lg:self-start">
          <div className="overflow-hidden rounded-xl border border-line bg-ink-2">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
                upstreams preview
              </span>
              <CopyButton text={nginxConfig} />
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed text-paper">
              {nginxConfig}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
