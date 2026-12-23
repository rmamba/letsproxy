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
- No service-role key, no custom database schema.

## Next steps (whenever you're ready)

- `/docs`, `/pricing` routes the nav already points to.
- Dockerfile + k8s manifests for deploy.

