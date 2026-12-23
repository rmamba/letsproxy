import { createClient } from "@/lib/supabase/server";
import {
  type UpstreamWithServers,
  type UpstreamServer,
  type Website,
} from "@/lib/nginx";
import { renderCaddyfile } from "@/lib/caddy";
import { buildTemplateMap, type TemplateConfig } from "@/lib/templates";
import { CopyButton } from "@/components/copy-button";

export default async function CaddyPage() {
  const supabase = await createClient();

  const [{ data: upstreamData }, { data: websiteData }, { data: templateData }] =
    await Promise.all([
      supabase
        .from("upstreams")
        .select("*, upstream_servers(*)")
        .order("name", { ascending: true }),
      supabase
        .from("websites")
        .select("*")
        .order("server_name", { ascending: true }),
      supabase.from("templates").select("name, config"),
    ]);

  const upstreams: UpstreamWithServers[] = (upstreamData ?? []).map((u) => {
    const { upstream_servers, ...rest } = u as typeof u & {
      upstream_servers: UpstreamServer[];
    };
    return { ...rest, servers: upstream_servers ?? [] } as UpstreamWithServers;
  });
  const websites = (websiteData ?? []) as Website[];
  const templates = buildTemplateMap(
    (templateData ?? []) as { name: string; config: TemplateConfig }[],
  );

  const caddyfile = renderCaddyfile(upstreams, websites, templates);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-paper">caddy.conf</h1>
        <p className="mt-1 text-sm text-mist">
          A Caddyfile generated from your websites. Backends are resolved to
          their upstream server addresses; TLS and HTTP→HTTPS are automatic in
          Caddy.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-ink-2">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
            Caddyfile
          </span>
          <CopyButton text={caddyfile} />
        </div>
        <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed text-paper">
          {caddyfile}
        </pre>
      </div>
    </div>
  );
}
