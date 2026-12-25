"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  validateUpstreamName,
  validateServerAddress,
  validateWeight,
  formatAddress,
  parseImport,
} from "@/lib/nginx";
import { assertAddressAllowed } from "@/lib/ssrf";
import { isAdminEmail } from "@/lib/authz";

export type ActionState = { error?: string; ok?: boolean };

// All actions run server-side and rely on RLS: every query is scoped to the
// authenticated user's rows, so a forged id can't touch another user's data.
async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return { supabase, user };
}

export async function createUpstream(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase, user } = await requireUser();

  const name = validateUpstreamName(String(formData.get("name") ?? ""));
  if (!name.ok) return { error: name.error };

  const { error } = await supabase
    .from("upstreams")
    .insert({ user_id: user.id, name: name.value });

  if (error) {
    if (error.code === "23505") {
      return { error: `An upstream named "${name.value}" already exists.` };
    }
    return { error: "Couldn't create the upstream. Please try again." };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function addServer(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase, user } = await requireUser();

  const upstreamId = String(formData.get("upstream_id") ?? "");
  if (!upstreamId) return { error: "Missing upstream." };

  const addr = validateServerAddress(String(formData.get("address") ?? ""));
  if (!addr.ok) return { error: addr.error };

  // Admins may target any address; everyone else is subject to the blocklist.
  if (!isAdminEmail(user.email)) {
    const blocked = await assertAddressAllowed(formatAddress(addr.value));
    if (blocked) return { error: blocked };
  }

  const weight = validateWeight(String(formData.get("weight") ?? ""));
  if (!weight.ok) return { error: weight.error };

  // RLS insert policy verifies the parent upstream belongs to this user, so
  // a spoofed upstream_id simply fails the policy check.
  const { error } = await supabase.from("upstream_servers").insert({
    upstream_id: upstreamId,
    address: formatAddress(addr.value),
    weight: weight.value,
  });

  if (error) {
    return { error: "Couldn't add the server. Check the upstream and retry." };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export type ImportState = {
  error?: string;
  ok?: boolean;
  created?: string[];
  skipped?: string[];
  invalid?: { name: string; reason: string }[];
  failed?: { name: string; reason: string }[];
};

export async function importUpstreams(
  _prev: ImportState,
  formData: FormData,
): Promise<ImportState> {
  const { supabase, user } = await requireUser();

  const parsed = parseImport(String(formData.get("payload") ?? ""));
  if (!parsed.ok) return { error: parsed.error };

  const { valid, invalid } = parsed.value;
  if (valid.length === 0 && invalid.length === 0) {
    return { error: "Nothing to import." };
  }

  // Non-admins: reject upstreams whose server addresses target a blocked range.
  if (!isAdminEmail(user.email)) {
    for (let i = valid.length - 1; i >= 0; i--) {
      for (const address of valid[i].addresses) {
        const blocked = await assertAddressAllowed(address);
        if (blocked) {
          invalid.push({ name: valid[i].name, reason: blocked });
          valid.splice(i, 1);
          break;
        }
      }
    }
  }

  // Load existing names so true duplicates can be skipped. If this query
  // itself errors, the table is almost certainly missing — surface that
  // directly rather than letting every insert fail with a vague message.
  const { data: existingRows, error: readErr } = await supabase
    .from("upstreams")
    .select("name")
    .eq("user_id", user.id);

  if (readErr) {
    return {
      error:
        `Couldn't read your upstreams: ${readErr.message}. ` +
        `If this mentions a missing table, run the supabase/migrations/0001_upstreams.sql migration.`,
    };
  }

  const existing = new Set((existingRows ?? []).map((r) => r.name as string));

  const created: string[] = [];
  // Genuine duplicates — names already in the DB.
  const skipped: string[] = valid
    .filter((u) => existing.has(u.name))
    .map((u) => u.name);
  // Real insert failures, reported separately with their reason.
  const failed: { name: string; reason: string }[] = [];

  for (const u of valid) {
    if (existing.has(u.name)) continue;

    const { data: ins, error } = await supabase
      .from("upstreams")
      .insert({ user_id: user.id, name: u.name })
      .select("id")
      .single();

    if (error || !ins) {
      // 23505 = unique violation created concurrently — a real duplicate.
      if (error?.code === "23505") {
        skipped.push(u.name);
      } else {
        failed.push({ name: u.name, reason: error?.message ?? "Insert failed." });
      }
      continue;
    }

    const rows = u.addresses.map((address) => ({
      upstream_id: ins.id as string,
      address,
      weight: null,
    }));
    const { error: serverErr } = await supabase
      .from("upstream_servers")
      .insert(rows);

    if (serverErr) {
      // Roll back the orphaned upstream so a retry is clean.
      await supabase.from("upstreams").delete().eq("id", ins.id);
      failed.push({ name: u.name, reason: serverErr.message });
      continue;
    }

    created.push(u.name);
  }

  revalidatePath("/dashboard");
  return { ok: true, created, skipped, invalid, failed };
}

export async function deleteServer(formData: FormData): Promise<void> {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await supabase.from("upstream_servers").delete().eq("id", id);
  revalidatePath("/dashboard");
}

export async function deleteUpstream(formData: FormData): Promise<void> {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  // Guard: refuse to delete an upstream that websites still point at, so we
  // never leave a website referencing a backend that no longer exists. The UI
  // also hides the button in that case; this is the server-side safety net.
  const { data: up } = await supabase
    .from("upstreams")
    .select("name")
    .eq("id", id)
    .maybeSingle();
  if (up?.name) {
    const { data: sites } = await supabase
      .from("websites")
      .select("backend, extra_locations");
    const inUse = (sites ?? []).some(
      (w) =>
        w.backend === up.name ||
        ((w.extra_locations as { backend?: string }[] | null) ?? []).some(
          (l) => l.backend === up.name,
        ),
    );
    if (inUse) return; // leave it; a linked upstream can't be deleted
  }

  // ON DELETE CASCADE removes child servers.
  await supabase.from("upstreams").delete().eq("id", id);
  revalidatePath("/dashboard");
}
