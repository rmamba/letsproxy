"use client";

import { useFormState, useFormStatus } from "react-dom";
import {
  saveCaddySettings,
  pushCaddyConfig,
  testConnection,
  diffConfig,
  type SettingsState,
} from "@/app/dashboard/settings/actions";

const field =
  "w-full rounded-md border border-line bg-ink-3 px-3 py-2 font-mono text-sm text-paper placeholder:text-mist/40 focus:border-amber";
const label = "block text-xs uppercase tracking-[0.15em] text-mist";

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center rounded-md bg-amber px-5 py-2.5 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5 disabled:opacity-60"
    >
      {pending ? "Saving…" : "Save settings"}
    </button>
  );
}

function ActionButton({
  idle,
  busy,
  primary,
}: {
  idle: string;
  busy: string;
  primary?: boolean;
}) {
  const { pending } = useFormStatus();
  const base =
    "inline-flex items-center rounded-md px-5 py-2.5 text-sm font-medium transition-colors disabled:opacity-60";
  const style = primary
    ? "bg-amber font-semibold text-ink hover:-translate-y-0.5 transition-transform"
    : "border border-line text-paper hover:border-amber hover:text-amber";
  return (
    <button type="submit" disabled={pending} className={`${base} ${style}`}>
      {pending ? busy : idle}
    </button>
  );
}

function DiffView({ diff }: { diff: string }) {
  return (
    <pre className="mt-3 max-h-96 overflow-auto rounded-md border border-line bg-ink p-4 font-mono text-[12px] leading-relaxed">
      {diff.split("\n").map((line, i) => {
        const c = line.startsWith("+")
          ? "text-teal"
          : line.startsWith("-")
            ? "text-amber-soft"
            : line.startsWith("@@")
              ? "text-mist"
              : "text-paper/70";
        return (
          <div key={i} className={c}>
            {line || " "}
          </div>
        );
      })}
    </pre>
  );
}

function Result({ state }: { state: SettingsState }) {
  if (state.error) {
    return (
      <p className="mt-3 rounded-md border border-amber/40 bg-amber/10 px-3 py-2 text-sm text-amber-soft">
        {state.error}
      </p>
    );
  }
  if (state.ok && state.message) {
    return (
      <>
        <p className="mt-3 rounded-md border border-teal/40 bg-teal/10 px-3 py-2 text-sm text-teal">
          {state.message}
        </p>
        {state.diff && <DiffView diff={state.diff} />}
      </>
    );
  }
  return null;
}

export function CaddySettingsForm({
  adminUrl,
  hasToken,
}: {
  adminUrl: string;
  hasToken: boolean;
}) {
  const [saveState, saveAction] = useFormState(
    saveCaddySettings,
    {} as SettingsState,
  );
  const [testState, testAction] = useFormState(
    testConnection,
    {} as SettingsState,
  );
  const [pushState, pushAction] = useFormState(
    pushCaddyConfig,
    {} as SettingsState,
  );
  const [diffState, diffAction] = useFormState(diffConfig, {} as SettingsState);

  return (
    <div className="max-w-xl space-y-6">
      <section className="rounded-xl border border-line bg-ink-2/70 p-5">
        <h2 className="font-display text-sm font-semibold text-paper">
          Caddy admin API
        </h2>
        <p className="mt-1 text-sm text-mist">
          The admin endpoint Let&apos;s Proxy pushes config to. Usually
          <span className="font-mono"> http://127.0.0.1:2019</span> on the proxy
          host.
        </p>

        <form action={saveAction} className="mt-4 space-y-4">
          <div>
            <label htmlFor="admin_url" className={label}>
              Admin URL
            </label>
            <input
              id="admin_url"
              name="admin_url"
              defaultValue={adminUrl}
              placeholder="http://127.0.0.1:2019"
              autoComplete="off"
              spellCheck={false}
              className={`mt-1.5 ${field}`}
            />
          </div>

          <div>
            <label htmlFor="auth_header" className={label}>
              Authorization header{" "}
              <span className="normal-case text-mist/60">(optional secret)</span>
            </label>
            <input
              id="auth_header"
              name="auth_header"
              type="password"
              autoComplete="off"
              placeholder={
                hasToken ? "•••••• (saved — leave blank to keep)" : "Bearer …"
              }
              className={`mt-1.5 ${field}`}
            />
            <label className="mt-2 flex items-center gap-2 text-xs text-mist">
              <input
                type="checkbox"
                name="remove_token"
                className="h-3.5 w-3.5 accent-amber"
              />
              Remove saved token
            </label>
            <p className="mt-1 text-xs text-mist/60">
              Stored server-side only; it is never sent back to the browser.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <SaveButton />
          </div>
          <Result state={saveState} />
        </form>

        <form action={testAction} className="mt-4 border-t border-line pt-4">
          <ActionButton idle="Test connection" busy="Testing…" />
          <Result state={testState} />
        </form>
      </section>

      <section className="rounded-xl border border-line bg-ink-2/70 p-5">
        <h2 className="font-display text-sm font-semibold text-paper">
          Push configuration
        </h2>
        <p className="mt-1 text-sm text-mist">
          Generates the Caddyfile from your current upstreams, websites and
          templates and loads it into Caddy via <span className="font-mono">/load</span>.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <form action={diffAction}>
            <ActionButton idle="Show diff" busy="Diffing…" />
          </form>
          <form action={pushAction}>
            <ActionButton idle="Push config to Caddy" busy="Pushing…" primary />
          </form>
        </div>
        <Result state={diffState} />
        <Result state={pushState} />
      </section>
    </div>
  );
}
