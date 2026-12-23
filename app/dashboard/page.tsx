import { redirect } from "next/navigation";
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
import { deleteServer, deleteUpstream } from "./actions";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // One round-trip for upstreams with their servers (RLS scopes to the user).
  const { data } = await supabase
    .from("upstreams")
    .select("*, upstream_servers(*)")
    .order("created_at", { ascending: true })
    .order("created_at", { referencedTable: "upstream_servers", ascending: true });

  const upstreams: UpstreamWithServers[] = (data ?? []).map((u) => {
    const { upstream_servers, ...rest } = u as typeof u & {
      upstream_servers: UpstreamServer[];
    };
    return { ...rest, servers: upstream_servers ?? [] } as UpstreamWithServers;
  });

  const name =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    user.email;

  const nginxConfig = renderNginxConfig(upstreams);

  return (
    <main className="relative z-10 mx-auto max-w-page px-6 py-16">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber">
            upstreams
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-paper">
            {name}
          </h1>
        </div>
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="inline-flex items-center rounded-md border border-line px-4 py-2 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
          >
            Sign out
          </button>
        </form>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.3fr_1fr]">
        {/* Left: manage upstreams */}
        <section>
          <div className="rounded-xl border border-line bg-ink-2/70 p-5">
            <h2 className="font-display text-sm font-semibold text-paper">
              New upstream
            </h2>
            <p className="mt-1 text-sm text-mist">
              A named group of one or more backend servers.
            </p>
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
              upstreams.map((u) => (
                <div
                  key={u.id}
                  className="rounded-xl border border-line bg-ink-2/70 p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-mono text-sm font-semibold text-amber">
                      {u.name}
                    </h3>
                    <form action={deleteUpstream}>
                      <input type="hidden" name="id" value={u.id} />
                      <button
                        type="submit"
                        className="font-mono text-[11px] uppercase tracking-[0.15em] text-mist transition-colors hover:text-amber-soft"
                      >
                        Remove
                      </button>
                    </form>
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
              ))
            )}
          </div>
        </section>

        {/* Right: live nginx preview */}
        <section className="lg:sticky lg:top-8 lg:self-start">
          <div className="overflow-hidden rounded-xl border border-line bg-ink-2">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
                nginx.conf preview
              </span>
              <CopyButton text={nginxConfig} />
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed text-paper">
              {nginxConfig}
            </pre>
          </div>
          <p className="mt-3 text-xs text-mist">
            This is what your upstreams will render to. Generation into a live
            nginx config comes in a later step.
          </p>
        </section>
      </div>
    </main>
  );
}
