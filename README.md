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

## Next steps (whenever you're ready)

- Emit the stored upstreams into a real nginx config and reload nginx.
- `/docs`, `/pricing` routes the nav already points to.
- Dockerfile + k8s manifests for deploy.

