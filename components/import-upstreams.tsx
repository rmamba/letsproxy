"use client";

import { useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { importUpstreams, type ImportState } from "@/app/dashboard/actions";

const initial: ImportState = {};

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex shrink-0 items-center rounded-md bg-amber px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5 disabled:opacity-60"
    >
      {pending ? "Importing…" : "Import"}
    </button>
  );
}

function Summary({ state }: { state: ImportState }) {
  if (state.error) {
    return (
      <p className="mt-3 rounded-md border border-amber/40 bg-amber/10 px-3 py-2 text-sm text-amber-soft">
        {state.error}
      </p>
    );
  }
  if (!state.ok) return null;

  const created = state.created ?? [];
  const skipped = state.skipped ?? [];
  const invalid = state.invalid ?? [];
  const failed = state.failed ?? [];

  return (
    <div className="mt-4 space-y-3 text-sm">
      <div className="flex flex-wrap gap-2 font-mono text-[12px]">
        <span className="rounded-md border border-teal/40 bg-teal/10 px-2.5 py-1 text-teal">
          {created.length} created
        </span>
        <span className="rounded-md border border-line bg-ink-3 px-2.5 py-1 text-mist">
          {skipped.length} skipped (already exist)
        </span>
        {invalid.length > 0 && (
          <span className="rounded-md border border-amber/40 bg-amber/10 px-2.5 py-1 text-amber-soft">
            {invalid.length} invalid
          </span>
        )}
        {failed.length > 0 && (
          <span className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-red-300">
            {failed.length} failed
          </span>
        )}
      </div>

      {failed.length > 0 && (
        <details className="text-red-300" open>
          <summary className="cursor-pointer text-xs uppercase tracking-[0.15em]">
            Failed
          </summary>
          <ul className="mt-1.5 space-y-1 font-mono text-[12px]">
            {failed.map((f) => (
              <li key={f.name}>
                <span className="text-paper">{f.name}</span> — {f.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      {skipped.length > 0 && (
        <details className="text-mist">
          <summary className="cursor-pointer text-xs uppercase tracking-[0.15em]">
            Skipped
          </summary>
          <p className="mt-1.5 font-mono text-[12px] leading-relaxed">
            {skipped.join(", ")}
          </p>
        </details>
      )}

      {invalid.length > 0 && (
        <details className="text-amber-soft" open>
          <summary className="cursor-pointer text-xs uppercase tracking-[0.15em]">
            Invalid
          </summary>
          <ul className="mt-1.5 space-y-1 font-mono text-[12px]">
            {invalid.map((i) => (
              <li key={i.name}>
                <span className="text-paper">{i.name}</span> — {i.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function ImportUpstreams() {
  const [state, action] = useFormState(importUpstreams, initial);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <details className="rounded-xl border border-line bg-ink-2/70 p-5">
      <summary className="cursor-pointer select-none font-display text-sm font-semibold text-paper">
        Import from JSON
      </summary>
      <p className="mt-1 text-sm text-mist">
        Paste a backends export. Upstreams that already exist are skipped, so
        re-importing the same file is safe.
      </p>

      <form ref={formRef} action={action} className="mt-4">
        <label htmlFor="payload" className="sr-only">
          JSON to import
        </label>
        <textarea
          id="payload"
          name="payload"
          rows={8}
          spellCheck={false}
          placeholder={'{\n  "api-backend": {\n    "servers": [{ "address": "10.0.0.4", "port": "8080" }]\n  }\n}'}
          className="w-full resize-y rounded-md border border-line bg-ink-3 px-3 py-2 font-mono text-[12px] leading-relaxed text-paper placeholder:text-mist/40 focus:border-amber"
        />
        <div className="mt-3">
          <Submit />
        </div>
      </form>

      <Summary state={state} />
    </details>
  );
}
