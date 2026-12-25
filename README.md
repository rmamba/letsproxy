# Let's Proxy — landing page

Next.js (App Router) · TypeScript · Tailwind CSS.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Where things live

- `lib/site-config.ts` — **all copy, nav, and CTAs.** Fix my guesses about the product here; the UI reads everything from this file.
- `app/globals.css` — design tokens (colors + the route-flow animation).
- `components/` — one file per section (`hero`, `features`, `code-peek`, `site-header`, `site-footer`) plus the signature `route-flow`.
- `app/page.tsx` — composes the sections.
- `app/login/page.tsx` — placeholder; the "Log in" link points at `/login`.

## Design tokens

Colors are CSS variables in `app/globals.css` and mapped to Tailwind classes
in `tailwind.config.ts` (`bg-ink`, `text-amber`, `border-line`, …). Change a
value once and it updates everywhere.

## Auth (Google login via Supabase)

Google is used **only for login** — no Google data is stored and no provider
tokens are requested. **See `SETUP.md`** for Supabase + Google Cloud config.

- `/login` — Continue with Google (a **server action** starts the flow; no client-side Supabase)
- `/dashboard` — protected; shows the signed-in identity
- `app/auth/callback` — exchanges the code for an httpOnly session cookie
- `middleware.ts` — session refresh + route protection
- No service-role key — the app uses only the public anon key, constrained by RLS.

## Upstreams (dashboard)

Signed-in users manage **upstreams** — named groups of backend server
addresses that map directly to nginx `upstream { ... }` blocks.

- `app/dashboard/page.tsx` — lists upstreams + servers, shows a live `nginx.conf` preview
- `app/dashboard/actions.ts` — server actions for create/add/delete (RLS-scoped)
- `lib/nginx.ts` — strict, injection-safe validators + the nginx renderer
- `supabase/migrations/0001_upstreams.sql` — `upstreams` / `upstream_servers` tables + RLS

**Security note:** every value a user enters is destined for an nginx config
file, so `lib/nginx.ts` validates names and addresses against strict
allow-lists (no `;`, `{`, `}`, whitespace, or schemes) at the server-action
boundary. This blocks config-injection before anything is stored.

## Websites (dashboard)

The dashboard is a sidebar layout (`app/dashboard/layout.tsx`) with three sections:

- **Upstreams** (`/dashboard/upstreams`) — manage upstreams + servers, import JSON
- **Websites** (`/dashboard/websites`) — virtual hosts that proxy a domain to an upstream
- **Templates** (`/dashboard/templates`) — reusable config fragments merged into websites (`lib/templates.ts`)
- **Settings** (`/dashboard/settings`) — connect to a Caddy admin API and push the generated config
- **caddy.conf** (`/dashboard/caddy`) — the same data rendered as a Caddyfile (`lib/caddy.ts`)
- **nginx.conf** (`/dashboard/config`) — the full generated config (upstreams + server blocks)

### Pushing to Caddy

Settings stores a Caddy admin URL (e.g. `http://127.0.0.1:2019`) and an optional
`Authorization` header. The credential is stored in `caddy_settings`, a
**deny-all** table only the service-role client reads — never exposed to the
browser (the Settings UI is write-only for the token). Actions:

- **Test connection** — `GET {admin}/config/` to confirm reachability/auth.
- **Show diff** — `POST {admin}/adapt` to convert the generated Caddyfile to
  Caddy's JSON without loading it, then diff it against the running `GET
  /config/` (unified diff via `lib/diff.ts`).
- **Push config** — `POST {admin}/load` with `Content-Type: text/caddyfile`.

### Other ways to ship the config

- **Webhook** — "Send config to webhook" POSTs `{ caddyfile, nginx, generatedAt }`
  to a user-set URL, HMAC-signed (`X-LetsProxy-Signature`) when a secret is set.
- **Config API** — `GET`/`POST /api/config/caddy` (and `/nginx`), authenticated
  with an API key (`Authorization: Bearer <key>` or `X-API-Key`), returns the raw
  config as `text/plain`. No unauthenticated access; only a SHA-256 hash of the
  key is stored. Rate-limited (30/min per IP, 120/min per key → `429` +
  `Retry-After`) via `lib/rate-limit.ts`. All outbound calls use a 10s timeout
  (`lib/http.ts`).

### Docker

`Dockerfile` (multi-stage, Next standalone) + `docker-compose.yml`. The image is
**generic** — no build-time env; all values (`SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) are read at runtime, so build once and
pass config at `docker run`. See `UBUNTU.md` §13. (`NEXT_PUBLIC_`-prefixed names
still work as a fallback.)

A website may select a **template**. At render time the template is applied
first and the website's own settings override it (template → website). Templates
carry `server {}` directives, main-`location` directives + headers, and raw
extra `location` blocks (with a `{{UPSTREAM}}` placeholder); every value is
validated on import against the same injection-safe rules.

A website maps 1:1 onto an nginx `server { }` block. The settings form covers
the typical parameters: domain + aliases, HTTP→HTTPS redirect, backend upstream
(+ http/https), `proxy_next_upstream`, `proxy_redirect` / `proxy_buffering` /
`proxy_ssl_verify`, `client_max_body_size`, read timeout, WebSocket support,
`proxy_set_header` map, and extra path locations. Files:

- `app/dashboard/websites/` — list, `new`, and `[id]` edit pages + `actions.ts`
- `components/website-form.tsx` — the settings form
- `lib/nginx.ts` — `renderWebsiteBlock` + the domain/header/size validators
- `supabase/migrations/0003_websites.sql` — `websites` table + RLS + grants

**Security:** every website value becomes an nginx directive, so domains,
header names/values, sizes, timeouts, and location paths are validated against
strict allow-lists in the server action before any write.

## Analytics

Optional Google Analytics (GA4), **consent-gated**. Set
`GA_MEASUREMENT_ID=G-XXXXXXXXXX` and a cookie-consent banner appears; gtag only
loads after the visitor **accepts** (declining or ignoring sets no GA cookies).
Leave the ID unset and there's no banner and no analytics at all.

- Read at runtime, so the same image works with or without it — no rebuild.
- The signed-in **dashboard is not tracked** by default; set
  `GA_TRACK_DASHBOARD=true` to include it. Public pages are tracked (after
  consent) regardless.

## Deploying

- `SETUP.md` — Supabase + Google OAuth + the SQL migrations.
- `UBUNTU.md` — full bare-metal Ubuntu deploy (systemd + Caddy), including the
  important note that a push replaces Caddy's whole config and how to keep the
  dashboard online through it.

## Next steps (whenever you're ready)

- Import websites from a `frontends.json` export (same pattern as upstreams).
- Emit the generated config to a real nginx instance and reload it.
- Dockerfile + k8s manifests for deploy.

