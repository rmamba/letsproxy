# Auth setup — Google login (Supabase)

Google is used **only to sign users in**. No Google data is stored, no provider
tokens are requested, and there's no custom database schema to run.

## 1. Supabase project

1. Create a project at https://supabase.com.
2. **Project Settings -> API** — copy into `.env.local` (see `.env.local.example`):
   - **Project URL** -> `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key -> `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key -> `SUPABASE_SERVICE_ROLE_KEY` (**server-only**) — required
     only for the Settings section, which stores the Caddy admin credential
     server-side. Login, upstreams, websites and templates work without it.
3. Set `NEXT_PUBLIC_SITE_URL` to your app's base URL (`http://localhost:3000` in dev).

## 2. Google OAuth credentials

1. In **Google Cloud Console -> APIs & Services -> Credentials**, create an
   **OAuth client ID** of type **Web application**.
2. Under **Authorized redirect URIs**, add your Supabase callback:
   ```
   https://YOUR-PROJECT.supabase.co/auth/v1/callback
   ```
   (Exact value is shown in Supabase -> Authentication -> Providers -> Google.)
3. Configure the **OAuth consent screen** (external). The default `email` /
   `profile` scopes are all that's needed to identify a user — you don't need
   any additional scopes.

## 3. Enable Google in Supabase

1. Supabase -> Authentication -> Providers -> Google -> enable, paste the
   Client ID and secret, save.
2. Supabase -> Authentication -> URL Configuration:
   - **Site URL**: `http://localhost:3000` (dev) — change for prod.
   - **Redirect URLs**: add `http://localhost:3000/auth/callback` and your
     production `/auth/callback`.

## 4. Database

Run the migrations in `supabase/migrations/` in order, in the Supabase
**SQL Editor** (or `supabase db push` with the CLI):

- `0001_upstreams.sql` — `upstreams` + `upstream_servers` tables, RLS, grants
- `0002_grants.sql` — grants fix (only needed if you ran an early copy of 0001 without grants)
- `0003_websites.sql` — `websites` table, RLS, grants
- `0004_templates.sql` — `templates` table, RLS, grants
- `0005_settings.sql` — `caddy_settings` table (deny-all; service-role only)
- `0006_webhook_api.sql` — webhook + config-API-key columns on `caddy_settings`
- `0007_service_role_grants.sql` — grants the data tables to `service_role` (the config API / webhook read as service_role; without this they return empty)

Each table enables RLS **and** grants the `authenticated` role access — both
are required, or the Data API returns `permission denied for table …`.

## 5. Run

```bash
npm install
npm run dev
```

`/login` -> Continue with Google -> you land on `/dashboard`, where you can
add upstreams and backend servers and see the generated nginx config.

---

## How it works (all server-side)

- `app/login/actions.ts` — a **server action** starts the OAuth flow. The PKCE
  code verifier is written to an httpOnly cookie; the browser only gets a
  redirect to Google. No client-side Supabase code exists.
- `app/auth/callback/route.ts` — exchanges the returned code for a Supabase
  session (httpOnly cookie). It reads no provider tokens.
- `middleware.ts` — refreshes the session on every request and redirects
  unauthenticated users away from `/dashboard`.
- `app/auth/signout/route.ts` — clears the session.

## Security posture

- **No Google data stored.** No refresh token is even requested (no offline
  access), so there's nothing sensitive to leak and no token table to protect.
- **Session is httpOnly.** The auth cookie can't be read by client-side JS,
  which mitigates token theft via XSS.
- **No service-role key.** The only Supabase key in the app is the anon key,
  which is public by design and constrained by row-level security.
- **Open-redirect safe.** The `?next=` parameter is validated to be a
  relative, same-site path before any redirect.
- **Email arrives pre-verified** from Google, so there's no verification step
  to build or bypass.
