"use client";

import { useFormState, useFormStatus } from "react-dom";
import type { Template } from "@/lib/templates";
import type { TemplateFormState } from "@/app/dashboard/templates/actions";

const field =
  "w-full rounded-md border border-line bg-ink-3 px-3 py-2 font-mono text-sm text-paper placeholder:text-mist/40 focus:border-amber";
const label = "block text-xs uppercase tracking-[0.15em] text-mist";

function Submit({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center rounded-md bg-amber px-6 py-2.5 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5 disabled:opacity-60"
    >
      {pending ? "Saving…" : editing ? "Save changes" : "Create template"}
    </button>
  );
}

const EXAMPLE = `{
  "server": {
    "ssl_protocols": "TLSv1.2 TLSv1.3"
  },
  "location": {
    "proxy_read_timeout": "300",
    "proxy_set_header": {
      "X-Forwarded-Proto": "$scheme"
    }
  },
  "locations": {
    "/ws/": [
      "proxy_pass {{UPSTREAM}}/ws/;",
      "proxy_set_header Upgrade $http_upgrade;",
      "proxy_set_header Connection \\"upgrade\\";",
      "proxy_http_version 1.1;"
    ]
  }
}`;

export function TemplateForm({
  action,
  template,
}: {
  action: (prev: TemplateFormState, fd: FormData) => Promise<TemplateFormState>;
  template?: Template;
}) {
  const [state, formAction] = useFormState(action, {} as TemplateFormState);
  const editing = Boolean(template);

  // Show the structural config only (description is edited separately).
  const configForEdit = template
    ? (() => {
        const { description: _d, ...rest } = template.config ?? {};
        return JSON.stringify(rest, null, 2);
      })()
    : EXAMPLE;

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <label htmlFor="name" className={label}>
          Name
        </label>
        <input
          id="name"
          name="name"
          defaultValue={template?.name}
          placeholder="ghost"
          autoComplete="off"
          spellCheck={false}
          className={`mt-1.5 ${field}`}
        />
      </div>

      <div>
        <label htmlFor="description" className={label}>
          Description <span className="normal-case text-mist/60">(optional)</span>
        </label>
        <input
          id="description"
          name="description"
          defaultValue={template?.description ?? ""}
          placeholder="Allows WebSocket connections to the server."
          autoComplete="off"
          className={`mt-1.5 ${field}`}
        />
      </div>

      <div>
        <label htmlFor="config" className={label}>
          Config <span className="normal-case text-mist/60">(JSON: server, location, locations)</span>
        </label>
        <textarea
          id="config"
          name="config"
          rows={18}
          spellCheck={false}
          defaultValue={configForEdit}
          className={`mt-1.5 ${field} leading-relaxed`}
        />
        <p className="mt-1 text-xs text-mist/60">
          Use <code className="text-mist">{"{{UPSTREAM}}"}</code> in raw location
          directives; it resolves to the website&apos;s backend.
        </p>
      </div>

      {state.error && (
        <p className="rounded-md border border-amber/40 bg-amber/10 px-3 py-2 text-sm text-amber-soft">
          {state.error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Submit editing={editing} />
        <a
          href="/dashboard/templates"
          className="text-sm text-mist transition-colors hover:text-paper"
        >
          Cancel
        </a>
      </div>
    </form>
  );
}
