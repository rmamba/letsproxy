import { createClient } from "@/lib/supabase/server";
import {
  renderNginxConfig,
  renderWebsitesConfig,
  type UpstreamWithServers,
  type UpstreamServer,
  type Website,
} from "@/lib/nginx";
import { buildTemplateMap, type TemplateConfig } from "@/lib/templates";
import { CopyButton } from "@/components/copy-button";

export default async function ConfigPage() {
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

  const config =
    "# ---- upstreams ----\n\n" +
    renderNginxConfig(upstreams) +
    "\n\n# ---- websites ----\n\n" +
    renderWebsitesConfig(websites, templates);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-paper">nginx.conf</h1>
        <p className="mt-1 text-sm text-mist">
          The full configuration generated from your upstreams and websites.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-ink-2">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-mist">
            generated config
          </span>
          <CopyButton text={config} />
        </div>
        <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed text-paper">
          {config}
        </pre>
      </div>
    </div>
  );
}
