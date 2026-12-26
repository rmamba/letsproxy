"use client";

import { useFormState, useFormStatus } from "react-dom";
import {
  saveCaddySettings,
  pushCaddyConfig,
  testConnection,
  diffConfig,
  saveWebhook,
  pushToWebhook,
  generateApiKey,
  revokeApiKey,
  type SettingsState,
} from "@/app/dashboard/settings/actions";
import { CopyButton } from "@/components/copy-button";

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
  adminConfig,
  hasToken,
  webhookUrl,
  hasWebhookSecret,
  apiKeyPrefix,
  apiKeyCreatedAt,
  siteUrl,
}: {
  adminUrl: string;
  adminConfig: string;
  hasToken: boolean;
  webhookUrl: string;
  hasWebhookSecret: boolean;
  apiKeyPrefix: string | null;
  apiKeyCreatedAt: string | null;
  siteUrl: string;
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
  const [webhookSaveState, webhookSaveAction] = useFormState(
    saveWebhook,
    {} as SettingsState,
  );
  const [webhookPushState, webhookPushAction] = useFormState(
    pushToWebhook,
    {} as SettingsState,
  );
  const [apiKeyState, apiKeyAction] = useFormState(
    generateApiKey,
    {} as SettingsState,
  );

  const apiBase = siteUrl || "https://your-domain";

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

          <div className="border-t border-line pt-4">
            <label htmlFor="admin_config" className={label}>
              Admin / global config{" "}
              <span className="normal-case text-mist/60">(prepended to every push)</span>
            </label>
            <textarea
              id="admin_config"
              name="admin_config"
              defaultValue={adminConfig}
              rows={7}
              autoComplete="off"
              spellCheck={false}
              placeholder={`{\n    admin 0.0.0.0:2019 {\n        origins 127.0.0.1 ${siteUrl ? new URL(siteUrl).host : "your-domain"}\n    }\n}`}
              className={`mt-1.5 ${field} font-mono text-xs leading-relaxed`}
            />
            <p className="mt-1.5 text-xs text-mist/60">
              Caddy&apos;s <span className="font-mono">/load</span> replaces the{" "}
              <em>entire</em> config. Put your global options block here — with
              the <span className="font-mono">admin</span> directive and its{" "}
              <span className="font-mono">origins</span> — so the admin endpoint
              survives each push instead of resetting and dropping the
              connection. It&apos;s prepended verbatim as the first block, ahead
              of the generated sites.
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

      {/* Webhook */}
      <section className="rounded-xl border border-line bg-ink-2/70 p-5">
        <h2 className="font-display text-sm font-semibold text-paper">Webhook</h2>
        <p className="mt-1 text-sm text-mist">
          Instead of pushing to Caddy directly, send the generated config to your
          own endpoint and apply it however you like. The POST body is{" "}
          <span className="font-mono">{"{ caddyfile, nginx, generatedAt }"}</span>;
          if you set a secret it&apos;s signed as{" "}
          <span className="font-mono">X-LetsProxy-Signature: sha256=…</span>.
        </p>

        <p className="mt-3 rounded-lg border border-line bg-ink-3/40 px-4 py-2.5 text-xs text-mist">
          <span className="text-paper">Have an internal Caddy?</span> Import our
          ready-made n8n flow (it verifies the signature and pushes to your
          Caddy admin API), then set your Caddy URL + secret in it. In n8n:{" "}
          <span className="text-paper">Workflows → Import from URL</span> →
          <br />
          <span className="font-mono break-all text-amber">{apiBase}/api/n8n/caddy-webhook</span>
        </p>

        <form action={webhookSaveAction} className="mt-4 space-y-4">
          <div>
            <label htmlFor="webhook_url" className={label}>
              Webhook URL
            </label>
            <input
              id="webhook_url"
              name="webhook_url"
              defaultValue={webhookUrl}
              placeholder="https://ops.example.com/hooks/caddy"
              autoComplete="off"
              spellCheck={false}
              className={`mt-1.5 ${field}`}
            />
          </div>
          <div>
            <label htmlFor="webhook_secret" className={label}>
              Signing secret{" "}
              <span className="normal-case text-mist/60">(optional)</span>
            </label>
            <input
              id="webhook_secret"
              name="webhook_secret"
              type="password"
              autoComplete="off"
              placeholder={
                hasWebhookSecret
                  ? "•••••• (saved — leave blank to keep)"
                  : "a shared secret for HMAC signing"
              }
              className={`mt-1.5 ${field}`}
            />
            <label className="mt-2 flex items-center gap-2 text-xs text-mist">
              <input
                type="checkbox"
                name="remove_webhook_secret"
                className="h-3.5 w-3.5 accent-amber"
              />
              Remove saved secret
            </label>
          </div>
          <SaveButton />
          <Result state={webhookSaveState} />
        </form>

        <form action={webhookPushAction} className="mt-4 border-t border-line pt-4">
          <ActionButton idle="Send config to webhook" busy="Sending…" />
          <Result state={webhookPushState} />
        </form>
      </section>

      {/* Config API */}
      <section className="rounded-xl border border-line bg-ink-2/70 p-5">
        <h2 className="font-display text-sm font-semibold text-paper">
          Config API
        </h2>
        <p className="mt-1 text-sm text-mist">
          Fetch the raw config from a server with an API key. Works with GET or
          POST; the key goes in a header — there is no unauthenticated access, so
          the config isn&apos;t exposed publicly.
        </p>

        {apiKeyPrefix ? (
          <p className="mt-3 font-mono text-[12px] text-mist">
            Active key: <span className="text-paper">{apiKeyPrefix}…</span>
            {apiKeyCreatedAt && (
              <span className="text-mist/60">
                {"  "}created {new Date(apiKeyCreatedAt).toLocaleDateString()}
              </span>
            )}
          </p>
        ) : (
          <p className="mt-3 text-sm text-mist/70">No API key yet.</p>
        )}

        {apiKeyState.ok && apiKeyState.apiKey && (
          <div className="mt-3 rounded-md border border-teal/40 bg-teal/10 p-3">
            <p className="text-sm text-teal">
              Copy this now — it won&apos;t be shown again:
            </p>
            <div className="mt-2 flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded bg-ink px-2 py-1 font-mono text-[12px] text-paper">
                {apiKeyState.apiKey}
              </code>
              <CopyButton text={apiKeyState.apiKey} />
            </div>
          </div>
        )}
        {apiKeyState.error && <Result state={apiKeyState} />}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <form action={apiKeyAction}>
            <ActionButton
              idle={apiKeyPrefix ? "Regenerate key" : "Generate key"}
              busy="Generating…"
            />
          </form>
          {apiKeyPrefix && (
            <form action={revokeApiKey}>
              <button
                type="submit"
                className="inline-flex items-center rounded-md border border-line px-5 py-2.5 text-sm font-medium text-mist transition-colors hover:text-amber-soft"
              >
                Revoke
              </button>
            </form>
          )}
        </div>

        <p className="mt-4 text-xs uppercase tracking-[0.15em] text-mist">
          Fetch from a server
        </p>
        <pre className="mt-1.5 overflow-x-auto rounded-md border border-line bg-ink p-3 font-mono text-[12px] text-paper/80">
          {`curl -H "Authorization: Bearer <key>" \\
  ${apiBase}/api/config/caddy`}
        </pre>
      </section>
    </div>
  );
}
