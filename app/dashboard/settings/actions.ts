"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  renderCaddyfile,
} from "@/lib/caddy";
import {
  type UpstreamWithServers,
  type UpstreamServer,
  type Website,
} from "@/lib/nginx";
import { buildTemplateMap, type TemplateConfig } from "@/lib/templates";
import { unifiedDiff } from "@/lib/diff";

export type SettingsState = {
  error?: string;
  ok?: boolean;
  message?: string;
  diff?: string;
};

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

// Build the Caddyfile from a user's current data (RLS-scoped reads).
async function buildCaddyfile(supabase: SupabaseServer): Promise<string> {
  const [{ data: upstreamData }, { data: websiteData }, { data: templateData }] =
    await Promise.all([
      supabase.from("upstreams").select("*, upstream_servers(*)"),
      supabase.from("websites").select("*"),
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
  return renderCaddyfile(upstreams, websites, templates);
}

function adminEndpoint(base: string, path: string): string | null {
  try {
    const u = new URL(base);
    u.pathname = path;
    return u.toString();
  } catch {
    return null;
  }
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return { supabase, user };
}

function serviceMissing(): SettingsState {
  return {
    error:
      "Settings storage isn't configured: set SUPABASE_SERVICE_ROLE_KEY so the Caddy credential can be kept server-side.",
  };
}

export async function saveCaddySettings(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { user } = await requireUser();

  const adminUrl = String(formData.get("admin_url") ?? "").trim();
  if (adminUrl) {
    try {
      const u = new URL(adminUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return { error: "Admin URL must start with http:// or https://." };
      }
    } catch {
      return { error: "Admin URL isn't a valid URL." };
    }
  }

  const newToken = String(formData.get("auth_header") ?? "").trim();
  const removeToken = formData.get("remove_token") === "on";

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return serviceMissing();
  }

  const row: Record<string, unknown> = {
    user_id: user.id,
    admin_url: adminUrl || null,
    updated_at: new Date().toISOString(),
  };
  // Only touch the secret when explicitly setting or removing it.
  if (removeToken) row.auth_header = null;
  else if (newToken) row.auth_header = newToken;

  const { error } = await admin
    .from("caddy_settings")
    .upsert(row, { onConflict: "user_id" });

  if (error) return { error: `Couldn't save: ${error.message}` };

  revalidatePath("/dashboard/settings");
  return { ok: true, message: "Settings saved." };
}

export async function pushCaddyConfig(
  _prev: SettingsState,
  _formData: FormData,
): Promise<SettingsState> {
  const { supabase, user } = await requireUser();

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return serviceMissing();
  }

  const { data: settings } = await admin
    .from("caddy_settings")
    .select("admin_url, auth_header")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!settings?.admin_url) {
    return { error: "Set the Caddy admin URL first, then save." };
  }

  const caddyfile = await buildCaddyfile(supabase);
  const auth = settings.auth_header as string | null;

  const endpoint = adminEndpoint(settings.admin_url as string, "/load");
  if (!endpoint) return { error: "Stored admin URL is invalid. Re-save it." };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "text/caddyfile",
        ...(auth ? { Authorization: auth } : {}),
      },
      body: caddyfile,
      cache: "no-store",
    });

    if (!res.ok) {
      const detail = (await res.text()).slice(0, 400);
      return {
        error: `Caddy returned ${res.status} ${res.statusText}${
          detail ? `: ${detail}` : ""
        }`,
      };
    }
    return { ok: true, message: `Config pushed to Caddy (HTTP ${res.status}).` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown error";
    return { error: `Couldn't reach Caddy at ${settings.admin_url}: ${msg}` };
  }
}

// Read-only connection + settings for the probe/diff actions.
async function loadConnection(): Promise<
  | { error: SettingsState }
  | { supabase: SupabaseServer; adminUrl: string; auth: string | null }
> {
  const { supabase, user } = await requireUser();
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { error: serviceMissing() };
  }
  const { data: settings } = await admin
    .from("caddy_settings")
    .select("admin_url, auth_header")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!settings?.admin_url) {
    return { error: { error: "Set the Caddy admin URL first, then save." } };
  }
  return {
    supabase,
    adminUrl: settings.admin_url as string,
    auth: (settings.auth_header as string | null) ?? null,
  };
}

export async function testConnection(
  _prev: SettingsState,
  _formData: FormData,
): Promise<SettingsState> {
  const conn = await loadConnection();
  if ("error" in conn) return conn.error;

  const endpoint = adminEndpoint(conn.adminUrl, "/config/");
  if (!endpoint) return { error: "Stored admin URL is invalid. Re-save it." };

  const authHeaders: Record<string, string> = conn.auth
    ? { Authorization: conn.auth }
    : {};

  try {
    const res = await fetch(endpoint, {
      headers: authHeaders,
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      return {
        error: `Reached ${conn.adminUrl} but it returned ${res.status} ${res.statusText}${
          detail ? `: ${detail}` : ""
        }`,
      };
    }
    const body = (await res.text()).trim();
    const loaded = body && body !== "null";
    return {
      ok: true,
      message: `Connected to Caddy (HTTP ${res.status}). ${
        loaded ? "A config is currently loaded." : "No config is loaded yet."
      }`,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown error";
    return { error: `Couldn't reach Caddy at ${conn.adminUrl}: ${msg}` };
  }
}

export async function diffConfig(
  _prev: SettingsState,
  _formData: FormData,
): Promise<SettingsState> {
  const conn = await loadConnection();
  if ("error" in conn) return conn.error;

  const caddyfile = await buildCaddyfile(conn.supabase);

  const currentUrl = adminEndpoint(conn.adminUrl, "/config/");
  const adaptUrl = adminEndpoint(conn.adminUrl, "/adapt");
  if (!currentUrl || !adaptUrl) {
    return { error: "Stored admin URL is invalid. Re-save it." };
  }
  const authHeaders: Record<string, string> = conn.auth
    ? { Authorization: conn.auth }
    : {};

  let currentJson: unknown;
  let adaptedJson: unknown;
  try {
    const [curRes, adaptRes] = await Promise.all([
      fetch(currentUrl, { headers: authHeaders, cache: "no-store" }),
      fetch(adaptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/caddyfile", ...authHeaders },
        body: caddyfile,
        cache: "no-store",
      }),
    ]);

    if (!curRes.ok) {
      return { error: `Couldn't read current config (HTTP ${curRes.status}).` };
    }
    const curText = (await curRes.text()).trim();
    currentJson = curText && curText !== "null" ? JSON.parse(curText) : null;

    if (!adaptRes.ok) {
      const detail = (await adaptRes.text()).slice(0, 400);
      return {
        error: `Caddy couldn't adapt the generated config (HTTP ${adaptRes.status})${
          detail ? `: ${detail}` : ""
        }`,
      };
    }
    const adapted = (await adaptRes.json()) as { result?: unknown };
    adaptedJson = adapted.result ?? null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown error";
    return { error: `Couldn't reach Caddy at ${conn.adminUrl}: ${msg}` };
  }

  const current = currentJson ? JSON.stringify(currentJson, null, 2) : "";
  const next = adaptedJson ? JSON.stringify(adaptedJson, null, 2) : "";
  const { text, changed } = unifiedDiff(current, next);

  if (!changed) {
    return { ok: true, message: "No changes — the running config already matches." };
  }
  return {
    ok: true,
    message: "Differences between the running config and a push:",
    diff: text,
  };
}
