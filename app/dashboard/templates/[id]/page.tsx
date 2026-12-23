import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Template } from "@/lib/templates";
import { TemplateForm } from "@/components/template-form";
import { updateTemplate } from "../actions";

export default async function EditTemplatePage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = await createClient();
  const { data: template } = await supabase
    .from("templates")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();

  if (!template) notFound();

  const action = updateTemplate.bind(null, params.id);

  return (
    <div className="max-w-2xl">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-paper">
          Edit template
        </h1>
        <p className="mt-1 font-mono text-sm text-mist">
          {(template as Template).name}
        </p>
      </div>
      <TemplateForm action={action} template={template as Template} />
    </div>
  );
}
