import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Website } from "@/lib/nginx";
import { WebsiteForm } from "@/components/website-form";
import { updateWebsite } from "../actions";

export default async function EditWebsitePage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = await createClient();

  const [{ data: site }, { data: upstreamRows }, { data: templateRows }] =
    await Promise.all([
      supabase.from("websites").select("*").eq("id", params.id).maybeSingle(),
      supabase.from("upstreams").select("name").order("name", { ascending: true }),
      supabase.from("templates").select("name").order("name", { ascending: true }),
    ]);

  if (!site) notFound();
  const upstreams = (upstreamRows ?? []).map((u) => u.name as string);
  const templates = (templateRows ?? []).map((t) => t.name as string);

  // Bind the id so the form sees a (prev, formData) action.
  const action = updateWebsite.bind(null, params.id);

  return (
    <div className="max-w-2xl">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-paper">
          Edit website
        </h1>
        <p className="mt-1 font-mono text-sm text-mist">
          {(site as Website).server_name}
        </p>
      </div>
      <WebsiteForm
        action={action}
        upstreams={upstreams}
        templates={templates}
        website={site as Website}
      />
    </div>
  );
}
