import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { Website } from "@/lib/nginx";
import { ImportWebsites } from "@/components/import-websites";
import { WebsitesList } from "@/components/websites-list";

export default async function WebsitesPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("websites")
    .select("*")
    .order("server_name", { ascending: true });

  const websites = (data ?? []) as Website[];
  const rows = websites.map((w) => ({
    id: w.id,
    server_name: w.server_name,
    backend: w.backend,
    aliases: w.aliases ?? [],
    enabled: w.enabled,
  }));

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-paper">Websites</h1>
          <p className="mt-1 text-sm text-mist">
            Virtual hosts that proxy a domain to an upstream.
          </p>
        </div>
        <Link
          href="/dashboard/websites/new"
          className="inline-flex shrink-0 items-center rounded-md bg-amber px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5"
        >
          New website
        </Link>
      </div>

      <div className="mb-6">
        <ImportWebsites />
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-5 py-12 text-center text-sm text-mist">
          No websites yet. Create one to route a domain to an upstream.
        </p>
      ) : (
        <WebsitesList websites={rows} />
      )}
    </div>
  );
}
