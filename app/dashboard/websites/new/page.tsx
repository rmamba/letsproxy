import { createClient } from "@/lib/supabase/server";
import { WebsiteForm } from "@/components/website-form";
import { createWebsite } from "../actions";

export default async function NewWebsitePage() {
  const supabase = await createClient();
  const [{ data: upstreamRows }, { data: templateRows }] = await Promise.all([
    supabase.from("upstreams").select("name").order("name", { ascending: true }),
    supabase.from("templates").select("name").order("name", { ascending: true }),
  ]);
  const upstreams = (upstreamRows ?? []).map((u) => u.name as string);
  const templates = (templateRows ?? []).map((t) => t.name as string);

  return (
    <div className="max-w-2xl">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-paper">
          New website
        </h1>
        <p className="mt-1 text-sm text-mist">
          Route a domain to one of your upstreams.
        </p>
      </div>
      <WebsiteForm
        action={createWebsite}
        upstreams={upstreams}
        templates={templates}
      />
    </div>
  );
}
