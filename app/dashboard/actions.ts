"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  validateUpstreamName,
  validateServerAddress,
  validateWeight,
  formatAddress,
} from "@/lib/nginx";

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
  const { supabase } = await requireUser();

  const upstreamId = String(formData.get("upstream_id") ?? "");
  if (!upstreamId) return { error: "Missing upstream." };

  const addr = validateServerAddress(String(formData.get("address") ?? ""));
  if (!addr.ok) return { error: addr.error };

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
  // ON DELETE CASCADE removes child servers.
  await supabase.from("upstreams").delete().eq("id", id);
  revalidatePath("/dashboard");
}
