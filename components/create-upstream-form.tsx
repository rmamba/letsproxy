"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createUpstream, type ActionState } from "@/app/dashboard/actions";

const initial: ActionState = {};

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex shrink-0 items-center rounded-md bg-amber px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5 disabled:opacity-60"
    >
      {pending ? "Creating…" : "Create upstream"}
    </button>
  );
}

export function CreateUpstreamForm() {
  const [state, action] = useFormState(createUpstream, initial);

  return (
    <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <div className="flex-1">
        <label htmlFor="name" className="sr-only">
          Upstream name
        </label>
        <input
          id="name"
          name="name"
          placeholder="api_backend"
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-md border border-line bg-ink-3 px-3 py-2 font-mono text-sm text-paper placeholder:text-mist/50 focus:border-amber"
        />
        {state.error && (
          <p className="mt-1.5 text-xs text-amber-soft">{state.error}</p>
        )}
      </div>
      <Submit />
    </form>
  );
}
