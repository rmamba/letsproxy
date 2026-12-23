"use client";

import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { addServer, type ActionState } from "@/app/dashboard/actions";

const initial: ActionState = {};

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex shrink-0 items-center rounded-md border border-line bg-ink-3 px-3 py-2 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber disabled:opacity-60"
    >
      {pending ? "Adding…" : "Add server"}
    </button>
  );
}

export function AddServerForm({ upstreamId }: { upstreamId: string }) {
  const [state, action] = useFormState(addServer, initial);
  const formRef = useRef<HTMLFormElement>(null);

  // Clear inputs after a successful add.
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <form ref={formRef} action={action} className="mt-3">
      <input type="hidden" name="upstream_id" value={upstreamId} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          name="address"
          placeholder="10.0.0.4:8080"
          autoComplete="off"
          spellCheck={false}
          aria-label="Server address"
          className="flex-1 rounded-md border border-line bg-ink-2 px-3 py-2 font-mono text-sm text-paper placeholder:text-mist/50 focus:border-amber"
        />
        <input
          name="weight"
          placeholder="weight"
          autoComplete="off"
          inputMode="numeric"
          aria-label="Weight (optional)"
          className="w-full rounded-md border border-line bg-ink-2 px-3 py-2 font-mono text-sm text-paper placeholder:text-mist/50 focus:border-amber sm:w-24"
        />
        <Submit />
      </div>
      {state.error && (
        <p className="mt-1.5 text-xs text-amber-soft">{state.error}</p>
      )}
    </form>
  );
}
