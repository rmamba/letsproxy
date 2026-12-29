# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Versions map to the `rmamba/letsproxy` image tags on Docker Hub.

## [2026.1229.0906]

- **fix various parsing bugs** to correctly generate configuration
- **added funding** info for donations
- **fixed color bug** on the main table showing websites

## [2026.1226.0244]

### Added

- **n8n webhook flow** for pushing config to an internal-network Caddy. It
  verifies the `X-LetsProxy-Signature` HMAC and `POST`s the Caddyfile to the
  Caddy admin API. Importable in n8n via URL (`/api/n8n/caddy-webhook`), which
  always serves the latest version; secret and Caddy URL are filled in after
  import. A link to it is shown in Settings → Webhook.

## [2026.1225.1758] — 2026-12-25

First public release.

### Added

- Landing page, **Pricing** and **Docs** pages; favicon from the app logo.
- **Google OAuth login** via Supabase (server-side PKCE, httpOnly cookies);
  login-only — no Google profile data is requested or stored.
- **Upstreams**: define backends with servers and weights; JSON import
  (duplicates skipped); sorted by name. Each upstream lists the websites that
  reference it.
- **Websites** (virtual hosts): full reverse-proxy options (TLS, timeouts, body
  size, headers, websockets, extra locations); JSON import. Shown as a
  filterable, paginated table (Active / Disabled / All).
- **Templates**: reusable config fragments merged into a website's config
  (template first, website overrides); view / edit / delete.
- **Config generation**: valid Caddyfile and nginx config from your
  definitions, with passive health checks included.
- **Settings → Caddy**: connect to the Caddy admin API, test the connection,
  diff generated vs. live config, and push.
- **Admin / global config** block, prepended to every generated Caddyfile so
  the admin endpoint and its origins survive `POST /load`.
- **Webhook push** and an **API-key config endpoint** (`GET`/`POST`
  `/api/config/caddy`) with per-IP and per-key rate limiting and request
  timeouts.
- **Live backend status** read from Caddy's `/reverse_proxy/upstreams`:
  per-website lights (enabled = green, failing = red, held ~90s so a dead
  backend stays red between requests) and a live upstream-pool diagnostic.
- **Delete confirmation** modal for websites; globe link to open each domain;
  icon buttons for enable/disable, edit and delete.
- Generic, **runtime-configured Docker image** (no build-time env) and
  `DOCKER.md` for the Docker Hub overview.
- Optional **Google Analytics 4**, consent-gated with a cookie banner and a
  "Cookie settings" re-open link; dashboard tracking off by default.

### Security

- Hardened **server-only token storage**; secret tables are deny-all under RLS
  and reached only via the service-role client.
- **SSRF guard** on the outbound URLs the portal fetches — the Caddy admin URL
  and webhook URL — with optional private-range blocking, extra CIDRs, host
  allow-list and an admin-email bypass. Upstream backend addresses are **not**
  restricted (the portal never dials them; they're written into your own
  Caddy's config).
- `Origin` header set on Caddy admin calls (works cross-host); injection-safe
  validation of every value that becomes proxy config.

### Guarded deletes

- Upstreams can only be deleted when no website references them.

[Unreleased]: https://github.com/rmamba/letsproxy/compare/2026.1229.0906...HEAD
[2026.1226.0244]: https://github.com/rmamba/letsproxy/releases/tag/2026.1226.0244
[2026.1225.1758]: https://github.com/rmamba/letsproxy/releases/tag/2026.1225.1758
