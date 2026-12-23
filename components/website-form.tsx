"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import type { Website, WebsiteExtraLocation } from "@/lib/nginx";
import type { WebsiteFormState } from "@/app/dashboard/websites/actions";

type HeaderRow = { name: string; value: string };

const DEFAULT_HEADERS: HeaderRow[] = [
  { name: "Host", value: "$host" },
  { name: "X-Real-IP", value: "$remote_addr" },
  { name: "X-Forwarded-For", value: "$proxy_add_x_forwarded_for" },
  { name: "X-Forwarded-Ssl", value: "on" },
];

const field =
  "w-full rounded-md border border-line bg-ink-3 px-3 py-2 font-mono text-sm text-paper placeholder:text-mist/40 focus:border-amber";
const label = "block text-xs uppercase tracking-[0.15em] text-mist";

function Toggle({
  name,
  defaultChecked,
  children,
}: {
  name: string;
  defaultChecked?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-2.5 text-sm text-paper">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="h-4 w-4 rounded border-line bg-ink-3 accent-amber"
      />
      {children}
    </label>
  );
}

function Section({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-line bg-ink-2/70 p-5">
      <h2 className="font-display text-sm font-semibold text-paper">{title}</h2>
      {desc && <p className="mt-1 text-sm text-mist">{desc}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Submit({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center rounded-md bg-amber px-6 py-2.5 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5 disabled:opacity-60"
    >
      {pending ? "Saving…" : editing ? "Save changes" : "Create website"}
    </button>
  );
}

export function WebsiteForm({
  action,
  upstreams,
  templates = [],
  website,
}: {
  action: (prev: WebsiteFormState, fd: FormData) => Promise<WebsiteFormState>;
  upstreams: string[];
  templates?: string[];
  website?: Website;
}) {
  const [state, formAction] = useFormState(action, {} as WebsiteFormState);
  const editing = Boolean(website);

  const [headers, setHeaders] = useState<HeaderRow[]>(
    website
      ? Object.entries(website.proxy_set_header).map(([name, value]) => ({
          name,
          value,
        }))
      : DEFAULT_HEADERS,
  );
  const [locations, setLocations] = useState<WebsiteExtraLocation[]>(
    website?.extra_locations ?? [],
  );

  return (
    <form action={formAction} className="space-y-6">
      {/* serialized complex fields */}
      <input type="hidden" name="headers" value={JSON.stringify(headers)} />
      <input
        type="hidden"
        name="extra_locations"
        value={JSON.stringify(locations)}
      />

      <Section title="Identity">
        <div>
          <label htmlFor="server_name" className={label}>
            Domain
          </label>
          <input
            id="server_name"
            name="server_name"
            defaultValue={website?.server_name}
            placeholder="app.example.com"
            autoComplete="off"
            spellCheck={false}
            className={`mt-1.5 ${field}`}
          />
        </div>
        <div>
          <label htmlFor="aliases" className={label}>
            Aliases <span className="normal-case text-mist/60">(one per line)</span>
          </label>
          <textarea
            id="aliases"
            name="aliases"
            rows={2}
            defaultValue={(website?.aliases ?? []).join("\n")}
            placeholder="www.example.com"
            spellCheck={false}
            className={`mt-1.5 ${field}`}
          />
        </div>
        <div>
          <label htmlFor="template" className={label}>
            Template <span className="normal-case text-mist/60">(optional)</span>
          </label>
          <select
            id="template"
            name="template"
            defaultValue={website?.template ?? ""}
            className={`mt-1.5 ${field}`}
          >
            <option value="">— none —</option>
            {templates.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-mist/60">
            Applied first; your settings below override it.
          </p>
        </div>
        <div className="flex flex-wrap gap-5">
          <Toggle name="enabled" defaultChecked={website?.enabled ?? true}>
            Enabled
          </Toggle>
          <Toggle
            name="http_redirect"
            defaultChecked={website?.http_redirect ?? true}
          >
            Redirect HTTP → HTTPS
          </Toggle>
        </div>
      </Section>

      <Section title="Backend" desc="Where requests to / are proxied.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="backend" className={label}>
              Upstream
            </label>
            <input
              id="backend"
              name="backend"
              list="upstream-options"
              defaultValue={website?.backend}
              placeholder="api-backend"
              autoComplete="off"
              spellCheck={false}
              className={`mt-1.5 ${field}`}
            />
            <datalist id="upstream-options">
              {upstreams.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </div>
          <div className="flex items-end">
            <Toggle
              name="proxy_pass_https"
              defaultChecked={website?.proxy_pass_https ?? false}
            >
              Use HTTPS to backend
            </Toggle>
          </div>
        </div>
      </Section>

      <Section title="Proxy behavior">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="client_max_body_size" className={label}>
              Max body size
            </label>
            <input
              id="client_max_body_size"
              name="client_max_body_size"
              defaultValue={website?.client_max_body_size ?? ""}
              placeholder="50m"
              className={`mt-1.5 ${field}`}
            />
          </div>
          <div>
            <label htmlFor="proxy_read_timeout" className={label}>
              Read timeout
            </label>
            <input
              id="proxy_read_timeout"
              name="proxy_read_timeout"
              defaultValue={website?.proxy_read_timeout ?? ""}
              placeholder="60s"
              className={`mt-1.5 ${field}`}
            />
          </div>
        </div>
        <div>
          <label htmlFor="proxy_next_upstream" className={label}>
            proxy_next_upstream
          </label>
          <input
            id="proxy_next_upstream"
            name="proxy_next_upstream"
            defaultValue={
              website?.proxy_next_upstream ??
              "error timeout invalid_header http_500 http_502 http_503 http_504"
            }
            className={`mt-1.5 ${field}`}
          />
        </div>
        <div className="flex flex-wrap gap-5">
          <Toggle name="websocket" defaultChecked={website?.websocket ?? false}>
            WebSocket support
          </Toggle>
          <Toggle
            name="proxy_buffering"
            defaultChecked={website?.proxy_buffering ?? false}
          >
            proxy_buffering
          </Toggle>
          <Toggle
            name="proxy_redirect"
            defaultChecked={website?.proxy_redirect ?? false}
          >
            proxy_redirect
          </Toggle>
          <Toggle
            name="proxy_ssl_verify"
            defaultChecked={website?.proxy_ssl_verify ?? false}
          >
            proxy_ssl_verify
          </Toggle>
        </div>
      </Section>

      <Section
        title="Request headers"
        desc="Sent to the backend with proxy_set_header."
      >
        <div className="space-y-2">
          {headers.map((h, i) => (
            <div key={i} className="flex gap-2">
              <input
                aria-label="Header name"
                value={h.name}
                onChange={(e) =>
                  setHeaders((rows) =>
                    rows.map((r, j) =>
                      j === i ? { ...r, name: e.target.value } : r,
                    ),
                  )
                }
                placeholder="Header-Name"
                spellCheck={false}
                className={`${field} sm:w-1/3`}
              />
              <input
                aria-label="Header value"
                value={h.value}
                onChange={(e) =>
                  setHeaders((rows) =>
                    rows.map((r, j) =>
                      j === i ? { ...r, value: e.target.value } : r,
                    ),
                  )
                }
                placeholder="$host"
                spellCheck={false}
                className={`${field} flex-1`}
              />
              <button
                type="button"
                aria-label="Remove header"
                onClick={() =>
                  setHeaders((rows) => rows.filter((_, j) => j !== i))
                }
                className="shrink-0 rounded-md border border-line px-3 text-mist hover:text-amber-soft"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setHeaders((rows) => [...rows, { name: "", value: "" }])}
          className="rounded-md border border-line px-3 py-1.5 text-xs uppercase tracking-[0.15em] text-mist hover:border-amber hover:text-amber"
        >
          + Add header
        </button>
      </Section>

      <Section
        title="Extra locations"
        desc="Additional paths that proxy to a different upstream."
      >
        <div className="space-y-2">
          {locations.map((loc, i) => (
            <div key={i} className="flex flex-wrap gap-2">
              <input
                aria-label="Path"
                value={loc.path}
                onChange={(e) =>
                  setLocations((rows) =>
                    rows.map((r, j) =>
                      j === i ? { ...r, path: e.target.value } : r,
                    ),
                  )
                }
                placeholder="/admin/"
                spellCheck={false}
                className={`${field} sm:w-32`}
              />
              <input
                aria-label="Upstream"
                list="upstream-options"
                value={loc.backend}
                onChange={(e) =>
                  setLocations((rows) =>
                    rows.map((r, j) =>
                      j === i ? { ...r, backend: e.target.value } : r,
                    ),
                  )
                }
                placeholder="admin-backend"
                spellCheck={false}
                className={`${field} flex-1`}
              />
              <input
                aria-label="Target path"
                value={loc.backendPath}
                onChange={(e) =>
                  setLocations((rows) =>
                    rows.map((r, j) =>
                      j === i ? { ...r, backendPath: e.target.value } : r,
                    ),
                  )
                }
                placeholder="/"
                spellCheck={false}
                className={`${field} sm:w-24`}
              />
              <button
                type="button"
                aria-label="Remove location"
                onClick={() =>
                  setLocations((rows) => rows.filter((_, j) => j !== i))
                }
                className="shrink-0 rounded-md border border-line px-3 text-mist hover:text-amber-soft"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            setLocations((rows) => [
              ...rows,
              { path: "", backend: "", backendPath: "" },
            ])
          }
          className="rounded-md border border-line px-3 py-1.5 text-xs uppercase tracking-[0.15em] text-mist hover:border-amber hover:text-amber"
        >
          + Add location
        </button>
      </Section>

      {state.error && (
        <p className="rounded-md border border-amber/40 bg-amber/10 px-3 py-2 text-sm text-amber-soft">
          {state.error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Submit editing={editing} />
        <a
          href="/dashboard/websites"
          className="text-sm text-mist transition-colors hover:text-paper"
        >
          Cancel
        </a>
      </div>
    </form>
  );
}
