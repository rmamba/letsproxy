import { TemplateForm } from "@/components/template-form";
import { createTemplate } from "../actions";

export default function NewTemplatePage() {
  return (
    <div className="max-w-2xl">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-paper">
          New template
        </h1>
        <p className="mt-1 text-sm text-mist">
          A reusable fragment websites can apply.
        </p>
      </div>
      <TemplateForm action={createTemplate} />
    </div>
  );
}
