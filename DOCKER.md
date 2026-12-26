# Let's Proxy

A multi-tenant web UI for managing [Caddy](https://caddyserver.com/) (and nginx)
reverse-proxy configuration. Define upstreams, websites and reusable templates
in a dashboard; Let's Proxy generates a valid Caddyfile / nginx config and pushes
it to your server over the Caddy admin API, a webhook, or an API-key endpoint.

- **Source & full docs:** https://github.com/rmamba/letsproxy
- **Hosted instance:** https://letspro.xyz

The image is **generic** — there is no build-time configuration. Every value
(Supabase URL/keys, site URL, etc.) is read at **runtime**, so the same image
works in any environment; just pass env vars at container start.

---

## Supported tags

- `latest` — latest stable build
- `x.y.z` — pinned release versions

Images are built from the `Dockerfile` in the repo (Next.js standalone output
on `node:20-alpine`). See the
[CHANGELOG](https://github.com/rmamba/letsproxy/blob/main/CHANGELOG.md) for
what each version contains.

---

## Quick start

Let's Proxy needs a [Supabase](https://supabase.com/) project (free tier is
fine) for auth and storage. Create one, then:

```bash
docker run -d \
  --name letsproxy \
  -p 127.0.0.1:3000:3000 \
  -e SUPABASE_URL=https://YOUR-PROJECT.supabase.co \
  -e SUPABASE_ANON_KEY=your-anon-public-key \
  -e SUPABASE_SERVICE_ROLE_KEY=your-service-role-key \
  -e SITE_URL=https://proxy.example.com \
  --restart unless-stopped \
  rmamba/letsproxy:latest
```

The app listens on **port 3000**. Run a TLS-terminating reverse proxy (Caddy or
nginx) in front of it in production — don't expose 3000 directly.

### docker compose

```yaml
services:
  app:
    image: rmamba/letsproxy:latest
    env_file: .env
    ports:
      - "127.0.0.1:3000:3000"
    restart: unless-stopped
```

With a `.env` file:

```ini
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=your-anon-public-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SITE_URL=https://proxy.example.com
```

---

## Environment variables

### Required

| Variable | Description |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL (Project Settings → API). |
| `SUPABASE_ANON_KEY` | Supabase anon/public key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase **service_role** (secret) key. Needed for Settings, webhook push and the config API. Server-only — never exposed to the browser. |
| `SITE_URL` | This app's public base URL, e.g. `https://proxy.example.com`. Used to build the Google OAuth redirect — use `https` in production. |

### Optional

| Variable | Default | Description |
|---|---|---|
| `GA_MEASUREMENT_ID` | — | Google Analytics 4 ID (`G-XXXXXXXXXX`). If unset, no analytics is injected. Consent-gated. |
| `GA_TRACK_DASHBOARD` | `false` | `true` also tracks the signed-in dashboard (default: public pages only). |
| `BLOCK_PRIVATE_NETWORKS` | `false` | Block the **Caddy admin URL** and **webhook URL** from targeting loopback / link-local / private / ULA ranges. For shared/multi-tenant hosting. Does **not** restrict upstream backend addresses. |
| `BLOCKED_CIDRS` | — | Extra CIDRs or bare IPs to block for those URLs, comma-separated. |
| `SSRF_ALLOW_HOSTS` | — | Exact `host[:port]` exceptions to allow despite the block, comma-separated. |
| `ADMIN_EMAILS` | — | Comma-separated Google-account emails that bypass the block above (may target any address, including private IPs). Operator-only. |
| `PORT` | `3000` | Port the server listens on. |

> **Backward compatibility:** the older `NEXT_PUBLIC_SUPABASE_URL`,
> `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_SITE_URL` names are still
> accepted as a fallback. Prefer the non-prefixed names.

---

## First-run setup

These one-time steps live in your Supabase project and Google Cloud console,
not in the container. Full walkthrough in the
[repo README](https://github.com/rmamba/letsproxy) and `SETUP.md`:

1. **Run the SQL migrations** (`supabase/migrations/*.sql`) in the Supabase SQL
   editor to create the tables, RLS policies and grants.
2. **Enable Google OAuth** in Supabase (Authentication → Providers), and set:
   - **Site URL** = your `SITE_URL` (e.g. `https://proxy.example.com`)
   - **Redirect URLs** include `https://proxy.example.com/auth/callback`
3. If you front the app with **nginx**, raise the proxy buffer sizes — Supabase
   auth cookies are large and the default buffers cause a 502 on
   `/auth/callback`:
   ```nginx
   proxy_buffer_size   16k;
   proxy_buffers     8 16k;
   proxy_busy_buffers_size 16k;
   ```

---

## Notes

- **Stateless container.** All state lives in Supabase; no volumes are needed.
  Scale horizontally behind a load balancer if you like.
- **Pushing to Caddy.** `POST /load` replaces Caddy's *entire* config. Set an
  **Admin / global config** block in Settings so the admin endpoint survives
  each push — see the repo docs and `UBUNTU.md`.
- **Health lights.** The dashboard reads live backend status from Caddy's
  `/reverse_proxy/upstreams` endpoint; generated configs include passive health
  checks so dead backends surface.

---

## Maintainer: build & publish

```bash
# From the repo root
docker build -t rmamba/letsproxy:latest -t rmamba/letsproxy:$(git describe --tags --always) .
docker push rmamba/letsproxy:latest
docker push rmamba/letsproxy:$(git describe --tags --always)
```

Multi-arch (amd64 + arm64) with Buildx:

```bash
docker buildx create --use --name letsproxy 2>/dev/null || docker buildx use letsproxy
docker buildx build \
  --platform linux/amd64,linux/arm64 \
  -t rmamba/letsproxy:latest \
  --push .
```

---

## License & issues

Open source — see the [GitHub repository](https://github.com/rmamba/letsproxy)
for the license, issues and contributions.
