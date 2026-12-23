"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  parseTemplateImport,
  validateTemplateConfig,
  TEMPLATE_NAME_RE,
  type TemplateConfig,
} from "@/lib/templates";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return { supabase, user };
}

export type TemplateImportState = {
  error?: string;
  ok?: boolean;
  created?: string[];
  skipped?: string[];
  invalid?: { name: string; reason: string }[];
  failed?: { name: string; reason: string }[];
};

export async function importTemplates(
  _prev: TemplateImportState,
  formData: FormData,
): Promise<TemplateImportState> {
  const { supabase, user } = await requireUser();

  const parsed = parseTemplateImport(String(formData.get("payload") ?? ""));
  if (!parsed.ok) return { error: parsed.error };

  const { valid, invalid } = parsed.value;
  if (valid.length === 0 && invalid.length === 0) {
    return { error: "Nothing to import." };
  }

  const { data: existingRows, error: readErr } = await supabase
    .from("templates")
    .select("name")
    .eq("user_id", user.id);

  if (readErr) {
    return {
      error:
        `Couldn't read your templates: ${readErr.message}. ` +
        `If this mentions a missing table, run supabase/migrations/0004_templates.sql.`,
    };
  }

  const existing = new Set((existingRows ?? []).map((r) => r.name as string));
  const created: string[] = [];
  const skipped: string[] = valid
    .filter((t) => existing.has(t.name))
    .map((t) => t.name);
  const failed: { name: string; reason: string }[] = [];

  for (const t of valid) {
    if (existing.has(t.name)) continue;
    const { error } = await supabase.from("templates").insert({
      user_id: user.id,
      name: t.name,
      description: t.description,
      config: t.config,
    });
    if (!error) created.push(t.name);
    else if (error.code === "23505") skipped.push(t.name);
    else failed.push({ name: t.name, reason: error.message });
  }

  revalidatePath("/dashboard/templates");
  return { ok: true, created, skipped, invalid, failed };
}

export type TemplateFormState = { error?: string; ok?: boolean };

// Parse the editor's fields (name, description, config JSON) into a row.
function parseTemplateForm(
  formData: FormData,
): { error: string } | { row: { name: string; description: string | null; config: TemplateConfig } } {
  const name = String(formData.get("name") ?? "").trim();
  if (!TEMPLATE_NAME_RE.test(name)) {
    return {
      error:
        "Name must be 1–32 chars: letters, numbers, hyphens, or underscores.",
    };
  }

  const description = String(formData.get("description") ?? "").trim();

  let body: unknown;
  try {
    body = JSON.parse(String(formData.get("config") ?? "{}"));
  } catch {
    return { error: "Config isn't valid JSON." };
  }
  // description is edited in its own field, not the JSON body.
  if (body && typeof body === "object") {
    delete (body as Record<string, unknown>).description;
  }

  const cfg = validateTemplateConfig(body);
  if (!cfg.ok) return { error: cfg.error };

  const config: TemplateConfig = { ...cfg.value };
  if (description) config.description = description;

  return { row: { name, description: description || null, config } };
}

export async function createTemplate(
  _prev: TemplateFormState,
  formData: FormData,
): Promise<TemplateFormState> {
  const { supabase, user } = await requireUser();
  const parsed = parseTemplateForm(formData);
  if ("error" in parsed) return { error: parsed.error };

  const { error } = await supabase
    .from("templates")
    .insert({ ...parsed.row, user_id: user.id });
  if (error) {
    if (error.code === "23505") {
      return { error: `A template named "${parsed.row.name}" already exists.` };
    }
    return { error: `Couldn't save: ${error.message}` };
  }

  revalidatePath("/dashboard/templates");
  redirect("/dashboard/templates");
}

export async function updateTemplate(
  id: string,
  _prev: TemplateFormState,
  formData: FormData,
): Promise<TemplateFormState> {
  const { supabase } = await requireUser();
  const parsed = parseTemplateForm(formData);
  if ("error" in parsed) return { error: parsed.error };

  const { error } = await supabase
    .from("templates")
    .update({ ...parsed.row, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    if (error.code === "23505") {
      return { error: `A template named "${parsed.row.name}" already exists.` };
    }
    return { error: `Couldn't save: ${error.message}` };
  }

  revalidatePath("/dashboard/templates");
  redirect("/dashboard/templates");
}

export async function deleteTemplate(formData: FormData): Promise<void> {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await supabase.from("templates").delete().eq("id", id);
  revalidatePath("/dashboard/templates");
}
