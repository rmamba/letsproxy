"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { unifiedDiff } from "@/lib/diff";
import { buildConfigs } from "@/lib/config";
import { fetchWithTimeout, describeFetchError } from "@/lib/http";
import { assertUrlAllowed } from "@/lib/ssrf";
import { isAdminEmail } from "@/lib/authz";

export type SettingsState = {
  error?: string;
  ok?: boolean;
  message?: string;
  diff?: string;
  apiKey?: string; // shown once, right after generation
};

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

function adminEndpoint(base: string, path: string): string | null {
  try {
    const u = new URL(base);
    u.pathname = path;
    return u.toString();
  } catch {
    return null;
  }
}

// Caddy's admin API enforces an Origin check (anti-DNS-rebinding). When pushing
// from a different host, the request is rejected unless Origin matches an
// allowed origin, so we send the admin endpoint's own origin.
function adminOrigin(base: string): string | null {
  try {
    return new URL(base).origin;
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
    if (!isAdminEmail(user.email)) {
      const blocked = await assertUrlAllowed(adminUrl);
      if (blocked) return { error: blocked };
    }
  }

  const newToken = String(formData.get("auth_header") ?? "").trim();
  const removeToken = formData.get("remove_token") === "on";

  const adminConfig = String(formData.get("admin_config") ?? "").trim();
  if (adminConfig.length > 20000) {
    return { error: "Admin config is too large (20 KB max)." };
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return serviceMissing();
  }

  const row: Record<string, unknown> = {
    user_id: user.id,
    admin_url: adminUrl || null,
    admin_config: adminConfig || null,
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
    .select("admin_url, auth_header, admin_config")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!settings?.admin_url) {
    return { error: "Set the Caddy admin URL first, then save." };
  }

  const { caddy: caddyfile } = await buildConfigs(supabase, user.id, {
    adminConfig: (settings.admin_config as string | null) ?? null,
  });
  const auth = settings.auth_header as string | null;

  const endpoint = adminEndpoint(settings.admin_url as string, "/load");
  if (!endpoint) return { error: "Stored admin URL is invalid. Re-save it." };
  if (!isAdminEmail(user.email)) {
    const blocked = await assertUrlAllowed(settings.admin_url as string);
    if (blocked) return { error: blocked };
  }
  const origin = adminOrigin(settings.admin_url as string);

  try {
    const res = await fetchWithTimeout(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "text/caddyfile",
        ...(origin ? { Origin: origin } : {}),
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
    return {
      error: `Couldn't reach Caddy at ${settings.admin_url}: ${describeFetchError(e)}`,
    };
  }
}

// Read-only connection + settings for the probe/diff actions.
async function loadConnection(): Promise<
  | { error: SettingsState }
  | {
      supabase: SupabaseServer;
      userId: string;
      isAdmin: boolean;
      adminUrl: string;
      auth: string | null;
      adminConfig: string | null;
    }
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
    .select("admin_url, auth_header, admin_config")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!settings?.admin_url) {
    return { error: { error: "Set the Caddy admin URL first, then save." } };
  }
  return {
    supabase,
    userId: user.id,
    isAdmin: isAdminEmail(user.email),
    adminUrl: settings.admin_url as string,
    auth: (settings.auth_header as string | null) ?? null,
    adminConfig: (settings.admin_config as string | null) ?? null,
  };
}

// --- Live website status, read from the connected Caddy server -------------
//
// Backends usually live on the Caddy server's private network, which the
// portal cannot (and must not) dial directly. So health is read from Caddy
// itself via the admin API's GET /reverse_proxy/upstreams endpoint, which
// reports each dial address and how many requests to it are currently failing.

export type UpstreamPoolEntry = {
  address: string;
  fails: number;
  requests: number;
};

export type WebsiteHealthResult =
  | { connected: false; reason: "no-connection" | "unreachable" | "service"; message?: string }
  | {
      connected: true;
      statuses: Record<string, "up" | "down" | "unknown">;
      pool: UpstreamPoolEntry[];
    };

// Normalize an upstream address to a bare host:port for matching (strip any
// scheme and path, lowercase).
function dialAddress(a: string): string {
  return a
    .trim()
    .replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, "")
    .replace(/\/.*$/, "")
    .toLowerCase();
}

export async function getWebsiteHealth(): Promise<WebsiteHealthResult> {
  const conn = await loadConnection();
  if ("error" in conn) {
    const msg = conn.error.error ?? "";
    if (/admin URL/i.test(msg)) return { connected: false, reason: "no-connection" };
    return { connected: false, reason: "service", message: msg };
  }

  const endpoint = adminEndpoint(conn.adminUrl, "/reverse_proxy/upstreams");
  if (!endpoint) return { connected: false, reason: "no-connection" };
  if (!conn.isAdmin) {
    const blocked = await assertUrlAllowed(conn.adminUrl);
    if (blocked) return { connected: false, reason: "unreachable", message: blocked };
  }

  const origin = adminOrigin(conn.adminUrl);
  const headers: Record<string, string> = {
    ...(origin ? { Origin: origin } : {}),
    ...(conn.auth ? { Authorization: conn.auth } : {}),
  };

  let rows: Array<{ address?: string; num_requests?: number; fails?: number }> = [];
  try {
    const res = await fetchWithTimeout(endpoint, { headers, cache: "no-store" });
    if (!res.ok) {
      return {
        connected: false,
        reason: "unreachable",
        message: `Caddy returned ${res.status} ${res.statusText}`,
      };
    }
    const body = await res.json();
    if (Array.isArray(body)) rows = body;
  } catch (e) {
    return { connected: false, reason: "unreachable", message: describeFetchError(e) };
  }

  const fails = new Map<string, number>();
  const pool: UpstreamPoolEntry[] = [];
  for (const r of rows) {
    if (typeof r?.address === "string") {
      const addr = dialAddress(r.address);
      fails.set(addr, Number(r.fails ?? 0));
      pool.push({
        address: addr,
        fails: Number(r.fails ?? 0),
        requests: Number(r.num_requests ?? 0),
      });
    }
  }

  const { data: sites } = await conn.supabase
    .from("websites")
    .select("id, backend, enabled");
  const { data: ups } = await conn.supabase
    .from("upstreams")
    .select("name, upstream_servers(address)");

  const nameToAddrs = new Map<string, string[]>();
  for (const u of (ups ?? []) as Array<{
    name: string;
    upstream_servers: { address: string }[] | null;
  }>) {
    nameToAddrs.set(u.name, (u.upstream_servers ?? []).map((s) => dialAddress(s.address)));
  }

  const statuses: Record<string, "up" | "down" | "unknown"> = {};
  for (const w of (sites ?? []) as Array<{
    id: string;
    backend: string;
    enabled: boolean;
  }>) {
    const addrs = nameToAddrs.get(w.backend) ?? [];
    let seen = 0;
    let failing = 0;
    for (const a of addrs) {
      if (fails.has(a)) {
        seen++;
        if ((fails.get(a) ?? 0) > 0) failing++;
      }
    }
    statuses[w.id] = seen === 0 ? "unknown" : failing > 0 ? "down" : "up";
  }

  return { connected: true, statuses, pool };
}

export async function testConnection(
  _prev: SettingsState,
  _formData: FormData,
): Promise<SettingsState> {
  const conn = await loadConnection();
  if ("error" in conn) return conn.error;

  const endpoint = adminEndpoint(conn.adminUrl, "/config/");
  if (!endpoint) return { error: "Stored admin URL is invalid. Re-save it." };
  if (!conn.isAdmin) {
    const blocked = await assertUrlAllowed(conn.adminUrl);
    if (blocked) return { error: blocked };
  }

  const origin = adminOrigin(conn.adminUrl);
  const authHeaders: Record<string, string> = {
    ...(origin ? { Origin: origin } : {}),
    ...(conn.auth ? { Authorization: conn.auth } : {}),
  };

  try {
    const res = await fetchWithTimeout(endpoint, {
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
    return {
      error: `Couldn't reach Caddy at ${conn.adminUrl}: ${describeFetchError(e)}`,
    };
  }
}

export async function diffConfig(
  _prev: SettingsState,
  _formData: FormData,
): Promise<SettingsState> {
  const conn = await loadConnection();
  if ("error" in conn) return conn.error;

  const { caddy: caddyfile } = await buildConfigs(conn.supabase, conn.userId, {
    adminConfig: conn.adminConfig,
  });

  const currentUrl = adminEndpoint(conn.adminUrl, "/config/");
  const adaptUrl = adminEndpoint(conn.adminUrl, "/adapt");
  if (!currentUrl || !adaptUrl) {
    return { error: "Stored admin URL is invalid. Re-save it." };
  }
  if (!conn.isAdmin) {
    const blocked = await assertUrlAllowed(conn.adminUrl);
    if (blocked) return { error: blocked };
  }
  const origin = adminOrigin(conn.adminUrl);
  const authHeaders: Record<string, string> = {
    ...(origin ? { Origin: origin } : {}),
    ...(conn.auth ? { Authorization: conn.auth } : {}),
  };

  let currentJson: unknown;
  let adaptedJson: unknown;
  try {
    const [curRes, adaptRes] = await Promise.all([
      fetchWithTimeout(currentUrl, { headers: authHeaders, cache: "no-store" }),
      fetchWithTimeout(adaptUrl, {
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
    return {
      error: `Couldn't reach Caddy at ${conn.adminUrl}: ${describeFetchError(e)}`,
    };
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

// =========================================================================
// Webhook + config API key
// =========================================================================

export async function saveWebhook(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { user } = await requireUser();

  const url = String(formData.get("webhook_url") ?? "").trim();
  if (url) {
    try {
      const u = new URL(url);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return { error: "Webhook URL must start with http:// or https://." };
      }
    } catch {
      return { error: "Webhook URL isn't a valid URL." };
    }
    if (!isAdminEmail(user.email)) {
      const blocked = await assertUrlAllowed(url);
      if (blocked) return { error: blocked };
    }
  }

  const newSecret = String(formData.get("webhook_secret") ?? "").trim();
  const removeSecret = formData.get("remove_webhook_secret") === "on";

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return serviceMissing();
  }

  const row: Record<string, unknown> = {
    user_id: user.id,
    webhook_url: url || null,
    updated_at: new Date().toISOString(),
  };
  if (removeSecret) row.webhook_secret = null;
  else if (newSecret) row.webhook_secret = newSecret;

  const { error } = await admin
    .from("caddy_settings")
    .upsert(row, { onConflict: "user_id" });
  if (error) return { error: `Couldn't save: ${error.message}` };

  revalidatePath("/dashboard/settings");
  return { ok: true, message: "Webhook settings saved." };
}

export async function pushToWebhook(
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
    .select("webhook_url, webhook_secret, admin_config")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!settings?.webhook_url) {
    return { error: "Set a webhook URL first, then save." };
  }
  if (!isAdminEmail(user.email)) {
    const blocked = await assertUrlAllowed(settings.webhook_url as string);
    if (blocked) return { error: blocked };
  }

  const { caddy, nginx } = await buildConfigs(supabase, user.id, {
    adminConfig: (settings.admin_config as string | null) ?? null,
  });
  const body = JSON.stringify({
    caddyfile: caddy,
    nginx,
    generatedAt: new Date().toISOString(),
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "lets-proxy-webhook/1",
  };
  // HMAC-SHA256 so the receiver can verify the payload is genuine.
  if (settings.webhook_secret) {
    const sig = crypto
      .createHmac("sha256", settings.webhook_secret as string)
      .update(body)
      .digest("hex");
    headers["X-LetsProxy-Signature"] = `sha256=${sig}`;
  }

  try {
    const res = await fetchWithTimeout(settings.webhook_url as string, {
      method: "POST",
      headers,
      body,
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      return {
        error: `Webhook returned ${res.status} ${res.statusText}${
          detail ? `: ${detail}` : ""
        }`,
      };
    }
    return { ok: true, message: `Config sent to webhook (HTTP ${res.status}).` };
  } catch (e) {
    return { error: `Couldn't reach the webhook: ${describeFetchError(e)}` };
  }
}

export async function generateApiKey(
  _prev: SettingsState,
  _formData: FormData,
): Promise<SettingsState> {
  const { user } = await requireUser();

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return serviceMissing();
  }

  // 32 random bytes, shown once. Only the hash is stored.
  const key = `lpk_${crypto.randomBytes(32).toString("hex")}`;
  const hash = crypto.createHash("sha256").update(key).digest("hex");
  const prefix = key.slice(0, 12);

  const { error } = await admin.from("caddy_settings").upsert(
    {
      user_id: user.id,
      api_key_hash: hash,
      api_key_prefix: prefix,
      api_key_created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) return { error: `Couldn't save: ${error.message}` };

  revalidatePath("/dashboard/settings");
  return {
    ok: true,
    message: "API key generated — copy it now; it won't be shown again.",
    apiKey: key,
  };
}

export async function revokeApiKey(_formData: FormData): Promise<void> {
  const { user } = await requireUser();
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return;
  }
  await admin
    .from("caddy_settings")
    .update({
      api_key_hash: null,
      api_key_prefix: null,
      api_key_created_at: null,
    })
    .eq("user_id", user.id);
  revalidatePath("/dashboard/settings");
}
