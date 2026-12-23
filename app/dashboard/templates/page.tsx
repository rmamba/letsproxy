import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { Template } from "@/lib/templates";
import { ImportTemplates } from "@/components/import-templates";
import { deleteTemplate } from "./actions";

function summarize(t: Template): string {
  const c = t.config ?? {};
  const bits: string[] = [];
  if (c.server) bits.push(`${Object.keys(c.server).length} server`);
  if (c.location) {
    const headers =
      c.location.proxy_set_header &&
      typeof c.location.proxy_set_header === "object"
        ? Object.keys(c.location.proxy_set_header as object).length
        : 0;
    const scalars = Object.keys(c.location).filter(
      (k) => k !== "proxy_set_header",
    ).length;
    if (scalars) bits.push(`${scalars} directive${scalars > 1 ? "s" : ""}`);
    if (headers) bits.push(`${headers} header${headers > 1 ? "s" : ""}`);
  }
  if (c.locations) {
    const n = Object.keys(c.locations).length;
    bits.push(`${n} location${n > 1 ? "s" : ""}`);
  }
  return bits.join(" · ") || "empty";
}

export default async function TemplatesPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("templates")
    .select("*")
    .order("name", { ascending: true });
  const templates = (data ?? []) as Template[];

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-paper">Templates</h1>
          <p className="mt-1 text-sm text-mist">
            Reusable config fragments. A website that selects a template gets the
            template applied first, then its own settings override.
          </p>
        </div>
        <Link
          href="/dashboard/templates/new"
          className="inline-flex shrink-0 items-center rounded-md bg-amber px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5"
        >
          New template
        </Link>
      </div>

      <div className="mb-6">
        <ImportTemplates />
      </div>

      {templates.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-5 py-12 text-center text-sm text-mist">
          No templates yet. Import some above, then select them on a website.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {templates.map((t) => (
            <li
              key={t.id}
              className="rounded-xl border border-line bg-ink-2/70 px-5 py-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <Link
                    href={`/dashboard/templates/${t.id}`}
                    className="font-mono text-sm font-semibold text-amber hover:underline"
                  >
                    {t.name}
                  </Link>
                  {t.description && (
                    <p className="mt-0.5 text-sm text-mist">{t.description}</p>
                  )}
                  <p className="mt-1 font-mono text-[12px] text-mist/70">
                    {summarize(t)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Link
                    href={`/dashboard/templates/${t.id}`}
                    className="font-mono text-[11px] uppercase tracking-[0.15em] text-mist transition-colors hover:text-amber"
                  >
                    Edit
                  </Link>
                  <form action={deleteTemplate}>
                    <input type="hidden" name="id" value={t.id} />
                    <button
                      type="submit"
                      className="font-mono text-[11px] uppercase tracking-[0.15em] text-mist transition-colors hover:text-amber-soft"
                    >
                      Delete
                    </button>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
