"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  validateDomain,
  validateUpstreamName,
  validateHeaderName,
  validateHeaderValue,
  validateSize,
  validateDuration,
  validateNextUpstream,
  parseWebsiteImport,
  type WebsiteExtraLocation,
} from "@/lib/nginx";

export type WebsiteFormState = { error?: string; ok?: boolean };

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return { supabase, user };
}

// Shared parse + validate of the website form fields into a DB row.
type ParsedRow = {
  error?: string;
  row?: Record<string, unknown>;
};

function parseForm(formData: FormData): ParsedRow {
  const serverName = validateDomain(String(formData.get("server_name") ?? ""));
  if (!serverName.ok) return { error: serverName.error };

  // aliases: newline/comma separated
  const aliasesRaw = String(formData.get("aliases") ?? "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const aliases: string[] = [];
  for (const a of aliasesRaw) {
    const d = validateDomain(a);
    if (!d.ok) return { error: `Alias ${d.error}` };
    aliases.push(d.value);
  }

  const backend = validateUpstreamName(String(formData.get("backend") ?? ""));
  if (!backend.ok) return { error: `Backend: ${backend.error}` };

  const nextUpstream = validateNextUpstream(
    String(formData.get("proxy_next_upstream") ?? ""),
  );
  if (!nextUpstream.ok) return { error: nextUpstream.error };

  const bodySize = validateSize(String(formData.get("client_max_body_size") ?? ""));
  if (!bodySize.ok) return { error: `Max body size: ${bodySize.error}` };

  const readTimeout = validateDuration(
    String(formData.get("proxy_read_timeout") ?? ""),
  );
  if (!readTimeout.ok) return { error: `Read timeout: ${readTimeout.error}` };

  // headers: JSON array of {name,value}
  const headers: Record<string, string> = {};
  try {
    const parsed = JSON.parse(String(formData.get("headers") ?? "[]")) as {
      name: string;
      value: string;
    }[];
    for (const h of parsed) {
      if (!h?.name && !h?.value) continue; // skip empty rows
      const n = validateHeaderName(h.name ?? "");
      if (!n.ok) return { error: n.error };
      const v = validateHeaderValue(h.value ?? "");
      if (!v.ok) return { error: v.error };
      headers[n.value] = v.value;
    }
  } catch {
    return { error: "Couldn't read the headers." };
  }

  // extra locations: JSON array of {path, backend, backendPath}
  const extraLocations: WebsiteExtraLocation[] = [];
  try {
    const parsed = JSON.parse(
      String(formData.get("extra_locations") ?? "[]"),
    ) as WebsiteExtraLocation[];
    for (const loc of parsed) {
      if (!loc?.path && !loc?.backend) continue;
      const path = (loc.path ?? "").trim();
      if (!/^\/[A-Za-z0-9/_.-]*$/.test(path)) {
        return { error: `Location path "${loc.path}" is invalid.` };
      }
      const b = validateUpstreamName(loc.backend ?? "");
      if (!b.ok) return { error: `Location ${path} backend: ${b.error}` };
      const bp = (loc.backendPath ?? "").trim();
      if (bp && !/^\/[A-Za-z0-9/_.-]*$/.test(bp)) {
        return { error: `Location ${path} target path is invalid.` };
      }
      extraLocations.push({ path, backend: b.value, backendPath: bp });
    }
  } catch {
    return { error: "Couldn't read the extra locations." };
  }

  const template = String(formData.get("template") ?? "").trim();
  if (template && !/^[A-Za-z0-9_-]{1,32}$/.test(template)) {
    return { error: "Template name is invalid." };
  }

  return {
    row: {
      server_name: serverName.value,
      aliases,
      enabled: formData.get("enabled") === "on",
      http_redirect: formData.get("http_redirect") === "on",
      template: template || null,
      backend: backend.value,
      proxy_pass_https: formData.get("proxy_pass_https") === "on",
      proxy_next_upstream: nextUpstream.value,
      proxy_redirect: formData.get("proxy_redirect") === "on",
      proxy_buffering: formData.get("proxy_buffering") === "on",
      proxy_ssl_verify: formData.get("proxy_ssl_verify") === "on",
      client_max_body_size: bodySize.value,
      proxy_read_timeout: readTimeout.value,
      websocket: formData.get("websocket") === "on",
      proxy_set_header: headers,
      extra_locations: extraLocations,
    },
  };
}

export async function createWebsite(
  _prev: WebsiteFormState,
  formData: FormData,
): Promise<WebsiteFormState> {
  const { supabase, user } = await requireUser();
  const parsed = parseForm(formData);
  if (parsed.error) return { error: parsed.error };

  const { error } = await supabase
    .from("websites")
    .insert({ ...parsed.row, user_id: user.id });

  if (error) {
    if (error.code === "23505") {
      return { error: `A website for ${parsed.row!.server_name} already exists.` };
    }
    return { error: `Couldn't save: ${error.message}` };
  }

  revalidatePath("/dashboard/websites");
  redirect("/dashboard/websites");
}

export async function updateWebsite(
  id: string,
  _prev: WebsiteFormState,
  formData: FormData,
): Promise<WebsiteFormState> {
  const { supabase } = await requireUser();
  const parsed = parseForm(formData);
  if (parsed.error) return { error: parsed.error };

  const { error } = await supabase
    .from("websites")
    .update({ ...parsed.row, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { error: `Couldn't save: ${error.message}` };

  revalidatePath("/dashboard/websites");
  redirect("/dashboard/websites");
}

export type WebsiteImportState = {
  error?: string;
  ok?: boolean;
  created?: string[];
  skipped?: string[];
  invalid?: { name: string; reason: string }[];
  failed?: { name: string; reason: string }[];
};

export async function importWebsites(
  _prev: WebsiteImportState,
  formData: FormData,
): Promise<WebsiteImportState> {
  const { supabase, user } = await requireUser();

  const parsed = parseWebsiteImport(String(formData.get("payload") ?? ""));
  if (!parsed.ok) return { error: parsed.error };

  const { valid, invalid } = parsed.value;
  if (valid.length === 0 && invalid.length === 0) {
    return { error: "Nothing to import." };
  }

  const { data: existingRows, error: readErr } = await supabase
    .from("websites")
    .select("server_name")
    .eq("user_id", user.id);

  if (readErr) {
    return {
      error:
        `Couldn't read your websites: ${readErr.message}. ` +
        `If this mentions a missing table, run supabase/migrations/0003_websites.sql.`,
    };
  }

  const existing = new Set(
    (existingRows ?? []).map((r) => r.server_name as string),
  );

  const created: string[] = [];
  const skipped: string[] = valid
    .filter((w) => existing.has(w.server_name))
    .map((w) => w.server_name);
  const failed: { name: string; reason: string }[] = [];

  // Batch the non-duplicates into one insert; on a batch error fall back to
  // per-row so one bad row doesn't sink the whole import.
  const toCreate = valid.filter((w) => !existing.has(w.server_name));

  if (toCreate.length > 0) {
    const rows = toCreate.map((w) => ({ ...w, user_id: user.id }));
    const { error } = await supabase.from("websites").insert(rows);

    if (!error) {
      created.push(...toCreate.map((w) => w.server_name));
    } else {
      for (const w of toCreate) {
        const { error: rowErr } = await supabase
          .from("websites")
          .insert({ ...w, user_id: user.id });
        if (!rowErr) {
          created.push(w.server_name);
        } else if (rowErr.code === "23505") {
          skipped.push(w.server_name);
        } else {
          failed.push({ name: w.server_name, reason: rowErr.message });
        }
      }
    }
  }

  revalidatePath("/dashboard/websites");
  return { ok: true, created, skipped, invalid, failed };
}

export async function deleteWebsite(formData: FormData): Promise<void> {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await supabase.from("websites").delete().eq("id", id);
  revalidatePath("/dashboard/websites");
}

export async function toggleWebsite(formData: FormData): Promise<void> {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  const enabled = formData.get("enabled") === "true";
  if (!id) return;
  await supabase.from("websites").update({ enabled }).eq("id", id);
  revalidatePath("/dashboard/websites");
}
