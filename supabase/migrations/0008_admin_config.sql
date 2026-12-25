-- Optional raw Caddy global/admin config, prepended to every generated
-- Caddyfile. Caddy's POST /load replaces the ENTIRE config, so if the pushed
-- Caddyfile has no global `admin` block, the admin endpoint resets to its
-- default and the remote admin connection is lost until Caddy restarts.
-- Storing the admin/global block here and prepending it on every build keeps
-- the admin endpoint (and its allowed origins) alive across pushes.
--
-- Lives on caddy_settings (deny-all RLS; service-role only) alongside the
-- other connection settings.

alter table public.caddy_settings
  add column if not exists admin_config text;
