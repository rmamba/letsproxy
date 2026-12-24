-- Webhook target + config API key for pushing/fetching the generated config.
-- These are secrets, so they live on caddy_settings, which is deny-all under
-- RLS (service-role access only — see 0005). The API key is stored as a
-- SHA-256 hash; the raw key is shown to the user once at generation and never
-- stored, so a database leak can't reveal usable keys.

alter table public.caddy_settings
  add column if not exists webhook_url        text,
  add column if not exists webhook_secret     text,   -- optional HMAC signing secret
  add column if not exists api_key_hash       text,   -- sha256 hex of the API key
  add column if not exists api_key_prefix     text,   -- first chars, for display only
  add column if not exists api_key_created_at timestamptz;

-- The config API endpoint looks a user up by this hash, so index it.
create unique index if not exists caddy_settings_api_key_hash_idx
  on public.caddy_settings (api_key_hash)
  where api_key_hash is not null;
