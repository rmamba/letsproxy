// Build the generated configs for one user, from any Supabase client.
// Used by the settings actions (session client) and the config API + webhook
// (service-role client). Reads are always scoped by user_id.

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  renderNginxConfig,
  renderWebsitesConfig,
  type UpstreamWithServers,
  type UpstreamServer,
  type Website,
} from "@/lib/nginx";
import { renderCaddyfile } from "@/lib/caddy";
import { buildTemplateMap, type TemplateConfig } from "@/lib/templates";

export type GeneratedConfigs = { caddy: string; nginx: string };

export async function buildConfigs(
  client: SupabaseClient,
  userId: string,
  opts: { adminConfig?: string | null } = {},
): Promise<GeneratedConfigs> {
  const [{ data: upstreamData }, { data: websiteData }, { data: templateData }] =
    await Promise.all([
      client
        .from("upstreams")
        .select("*, upstream_servers(*)")
        .eq("user_id", userId)
        .order("name", { ascending: true }),
      client
        .from("websites")
        .select("*")
        .eq("user_id", userId)
        .order("server_name", { ascending: true }),
      client.from("templates").select("name, config").eq("user_id", userId),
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

  // Caddy's /load replaces the whole config, so the admin/global block (which
  // defines the admin endpoint and its allowed origins) must be included in
  // every push or the remote admin connection drops. Prepend it verbatim — it
  // must be the first block in the Caddyfile.
  const adminBlock = (opts.adminConfig ?? "").trim();
  const caddyBody = renderCaddyfile(upstreams, websites, templates);
  const caddy = adminBlock ? `${adminBlock}\n\n${caddyBody}` : caddyBody;
  const nginx =
    "# ---- upstreams ----\n\n" +
    renderNginxConfig(upstreams) +
    "\n\n# ---- websites ----\n\n" +
    renderWebsitesConfig(websites, templates);

  return { caddy, nginx };
}
