# Deploying Let's Proxy on a bare-metal Ubuntu server

This walks through a production install on Ubuntu 22.04 / 24.04: the Next.js app
under systemd, fronted by Caddy for automatic HTTPS, with Caddy's admin API as
the push target.

## Architecture

```
            :443 / :80                         :2019 (admin, localhost only)
  Internet ───────────▶  Caddy  ──┬── reverse_proxy ──▶  Next.js app  :3000 (localhost)
                                  │                       (Let's Proxy UI)
                                  └── reverse_proxy ──▶  your proxied backends
                          ▲
                          │  POST /load  (the app pushes generated config here)
                          └── Let's Proxy app
```

- **Supabase** (auth + database) is the hosted cloud project you already set up
  in `SETUP.md` — nothing to install on the server.
- **The app** is a normal Next.js server on `127.0.0.1:3000`, not exposed directly.
- **Caddy** terminates TLS and is also the thing the app pushes config to.

> [!IMPORTANT]
> **`POST /load` replaces Caddy's entire configuration.** If the Caddy that
> serves the Let's Proxy UI is the same instance you push to, the first push
> **wipes the UI's own site block** and the dashboard goes offline (the admin
> API keeps working, but nothing is served on :443).
>
> The fix is simple and is the whole point of the tool: **register the Let's
> Proxy UI as one of its own websites**, so every generated config includes it.
> Steps are in [§8](#8-put-the-ui-behind-caddy-safely). If you'd rather keep
> them separate, [§8 Option B](#option-b-keep-the-ui-on-a-separate-server)
> covers that.

---

## 1. Prerequisites

- A server running Ubuntu 22.04 or 24.04 with a sudo-capable, non-root user.
- A domain for the dashboard (e.g. `proxy.example.com`) with an **A/AAAA record
  pointing at the server's public IP**. TLS can't be issued without this.
- Ports 80 and 443 open to the internet (see [§7](#7-firewall)).

## 2. Install Node.js 20 LTS

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # v20.x
```

## 3. Install Caddy

From the official Caddy apt repository:

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update
sudo apt install -y caddy
caddy version
```

This installs Caddy as a systemd service (`caddy.service`) with its admin API on
`127.0.0.1:2019` by default — **localhost only**, which is exactly what we want.

## 4. Create a service user and fetch the app

```bash
sudo useradd --system --create-home --home-dir /opt/lets-proxy --shell /usr/sbin/nologin letsproxy

# Copy the project onto the server (git clone, scp, or unzip the delivered zip)
# so that /opt/lets-proxy contains package.json, app/, lib/, etc.
sudo chown -R letsproxy:letsproxy /opt/lets-proxy
```

Install dependencies as the service user:

```bash
sudo -u letsproxy bash -lc 'cd /opt/lets-proxy && npm ci'
```

## 5. Configure the environment

Secrets live in a root-owned file the service reads, not in the shell. Create
`/etc/lets-proxy.env`:

```bash
sudo install -m 600 -o letsproxy -g letsproxy /dev/null /etc/lets-proxy.env
sudo -u letsproxy tee /etc/lets-proxy.env >/dev/null <<'EOF'
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=your-anon-public-key
SITE_URL=https://proxy.example.com
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NODE_ENV=production
PORT=3000
EOF
```

- `SITE_URL` must be the **https** dashboard URL — it's used to build the Google
  OAuth redirect.
- `SUPABASE_SERVICE_ROLE_KEY` is only needed for the Settings section; keep this
  file `600` and owned by `letsproxy`.

## 6. Supabase and Google OAuth

Follow `SETUP.md` once (hosted Supabase project, run migrations `0001`–`0005`,
enable the Google provider). For production, in the Google Cloud console and in
Supabase → Authentication → URL Configuration, add:

- Authorized redirect (Supabase): `https://YOUR-PROJECT.supabase.co/auth/v1/callback`
- App redirect URL: `https://proxy.example.com/auth/callback`
- Supabase **Site URL**: `https://proxy.example.com`

## 7. Build

```bash
sudo -u letsproxy bash -lc 'cd /opt/lets-proxy && npm run build'
```

(No env is needed at build time — every value is read at runtime.)

## 8. Run the app under systemd

Create `/etc/systemd/system/lets-proxy.service`:

```ini
[Unit]
Description=Let's Proxy (Next.js)
After=network.target

[Service]
Type=simple
User=letsproxy
Group=letsproxy
WorkingDirectory=/opt/lets-proxy
EnvironmentFile=/etc/lets-proxy.env
ExecStart=/opt/lets-proxy/node_modules/.bin/next start -H 127.0.0.1 -p 3000
Restart=on-failure
RestartSec=5
# hardening
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/lets-proxy

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now lets-proxy
sudo systemctl status lets-proxy
curl -I http://127.0.0.1:3000   # should return HTTP 200/307
```

Logs: `journalctl -u lets-proxy -f`.

## 9. Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Do **not** open `2019` (Caddy admin) or `3000` (the app) to the internet — both
stay on localhost.

## 10. Put the UI behind Caddy (safely)

### Option A — register the UI as its own website (recommended)

This makes the dashboard survive every push, because it becomes part of the
generated config.

1. **Bootstrap once.** Before any push, give Caddy a minimal config so you can
   reach the dashboard over HTTPS. Put this in `/etc/caddy/Caddyfile`:

   ```caddyfile
   proxy.example.com {
       reverse_proxy 127.0.0.1:3000
   }
   ```

   ```bash
   sudo systemctl restart caddy
   ```

   Caddy will obtain a certificate and serve the dashboard at
   `https://proxy.example.com`.

2. **Dogfood it.** Log in, then in the dashboard create:
   - an **Upstream** named e.g. `lets-proxy-ui` with server `127.0.0.1:3000`
   - a **Website** for `proxy.example.com` whose backend is `lets-proxy-ui`
3. In **Settings**, set the admin URL to `http://127.0.0.1:2019` (no token
   needed for a localhost admin API), **Test connection**, then **Show diff**
   and **Push**.

   From now on the generated config always includes the dashboard's own site, so
   pushes never take it offline. (You can confirm on the **caddy.conf** page that
   a `proxy.example.com { reverse_proxy 127.0.0.1:3000 }` block is present before
   pushing.)

> After the first successful push, Caddy is running the config from the app, not
> `/etc/caddy/Caddyfile`. That's expected. Keep the bootstrap Caddyfile around as
> a recovery starting point.

### Option B — keep the UI on a separate server

If you'd rather not manage the UI through the tool, run the push-target Caddy as
above but serve the dashboard from a **second** TLS terminator that the push
never touches — e.g. a separate Caddy instance with its own admin port/config, or
nginx. The push-target Caddy is then dedicated to your proxied backends only.

## 11. Recovery

If a push ever leaves Caddy serving something you didn't intend, reload the
bootstrap config directly:

```bash
sudo caddy reload --config /etc/caddy/Caddyfile
# or, via the admin API:
curl -X POST http://127.0.0.1:2019/load \
  -H "Content-Type: text/caddyfile" \
  --data-binary @/etc/caddy/Caddyfile
```

You'll be back on the bootstrap config and can reach the dashboard to fix things.

## 12. Updating to a new version

```bash
# deploy the new code into /opt/lets-proxy (git pull or re-upload), then:
sudo -u letsproxy bash -lc 'cd /opt/lets-proxy && npm ci && set -a && . /etc/lets-proxy.env && set +a && npm run build'
sudo systemctl restart lets-proxy
```

If the update adds a migration (a new file under `supabase/migrations/`), run it
in the Supabase SQL editor before restarting.

## 13. Running in Docker (alternative to §4–8)

A `Dockerfile` (multi-stage, Next standalone output) and `docker-compose.yml`
are included.

> The image is **generic**: it needs **no env at build time**. Every value is
> read at runtime, server-side, so you build the image once and pass config at
> container start. (All Supabase access is server-side, so these never need the
> `NEXT_PUBLIC_` prefix.)

Create a `.env` next to the compose file:

```bash
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=your-anon-public-key
SITE_URL=https://proxy.example.com
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Build and run:

```bash
docker compose up -d --build
```

The container listens on `127.0.0.1:3000` only; front it with the host Caddy
exactly as in §10. Everything about the `POST /load` caveat applies unchanged.

Without compose — build once, run anywhere:

```bash
docker build -t lets-proxy .

docker run -d --name lets-proxy -p 127.0.0.1:3000:3000 \
  -e SUPABASE_URL=https://YOUR-PROJECT.supabase.co \
  -e SUPABASE_ANON_KEY=your-anon-public-key \
  -e SITE_URL=https://proxy.example.com \
  -e SUPABASE_SERVICE_ROLE_KEY=your-service-role-key \
  lets-proxy
```

The same image runs in any environment — just change the `-e` values (or the
`--env-file`). The older `NEXT_PUBLIC_`-prefixed names are still accepted as a
fallback, so an existing `.env` keeps working.

## 14. Pushing config without the built-in Caddy push

Two alternatives to the dashboard's direct push, both under **Settings**:

- **Webhook** — set a URL (and optional signing secret). "Send config to
  webhook" `POST`s `{ caddyfile, nginx, generatedAt }` as JSON; with a secret it
  adds `X-LetsProxy-Signature: sha256=<hmac>`. Your receiver verifies the
  signature and applies the config however it wants (e.g. `POST`s the
  `caddyfile` to its local `:2019/load`).
- **Config API** — generate an API key, then fetch the raw config from any
  server:

  ```bash
  curl -H "Authorization: Bearer <key>" https://proxy.example.com/api/config/caddy
  # nginx also available:
  curl -H "Authorization: Bearer <key>" https://proxy.example.com/api/config/nginx
  ```

  GET and POST both work; the key may also be sent as `X-API-Key`. There is **no
  unauthenticated access** — the config reveals internal hosts/ports, so a key is
  always required. Only a SHA-256 hash of the key is stored; the raw key is shown
  once at generation.

  The endpoint is rate-limited: **30 req/min per IP** (throttles key-guessing)
  and **120 req/min per key**, returning `429` with `Retry-After`. All outbound
  calls (Caddy admin + webhook) have a **10s timeout**. The limiter is in-memory
  per instance — behind a multi-instance load balancer, back it with Redis for a
  strict global limit. The per-IP limit trusts `X-Forwarded-For`, so make sure
  the app only receives traffic via your Caddy/reverse proxy, not directly.

## 15. Shared / multi-tenant hosting: SSRF guard

The server makes outbound requests to each tenant's **Caddy admin URL** and
**webhook URL**. On a shared deployment, stop tenants from aiming those at
local or internal addresses (loopback, `169.254.169.254` cloud metadata,
`10.x`/`192.168.x`) with env vars — enforced on save *and* on every push/test/
diff/webhook call, resolving hostnames so a name pointing at a private IP is
also caught:

```bash
BLOCK_PRIVATE_NETWORKS=true              # block loopback/link-local/private/ULA
BLOCKED_CIDRS=203.0.113.0/24             # optional: extra CIDRs / bare IPs
SSRF_ALLOW_HOSTS=caddy.internal:2019     # optional: exact host[:port] exceptions
```

The guard also covers **upstream server addresses** (not just the admin/webhook
URLs), so tenants can't add an upstream pointing at a private/internal IP either.

**Admin exemption.** List trusted operators by email so *they* can target any
address — including the private IPs a self-hoster legitimately uses:

```bash
ADMIN_EMAILS=me@example.com,ops@example.com
```

The email is matched against the signed-in Google account. Admins bypass the
blocklist everywhere (admin URL, webhook, upstream addresses); everyone else is
subject to it.

These are **operator-only** (env), never tenant-editable — a tenant must not be
able to disable their own guard. Default (all unset) is no blocking, so
single-tenant self-host with a `127.0.0.1:2019` admin and private upstreams is
unaffected; turn it on where untrusted tenants configure their own URLs.

## 16. Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Dashboard 502 from Caddy | app not running — `journalctl -u lets-proxy -f` |
| Dashboard offline right after a push | the generated config has no site for the dashboard domain — recover (§11), then do Option A step 2 |
| `permission denied for table …` | a migration or its grants weren't run — see `SETUP.md` |
| Settings says service key missing | `SUPABASE_SERVICE_ROLE_KEY` absent from `/etc/lets-proxy.env` |
| Google login loops / redirect error | `SITE_URL` or the Supabase/Google redirect URLs don't match the real https domain |
| TLS not issued | DNS A/AAAA record not pointing at the server, or port 80/443 blocked |
| Test connection fails | admin URL wrong, or Caddy admin not on `127.0.0.1:2019` |
