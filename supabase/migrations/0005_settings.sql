-- Per-user connection settings for pushing config to a Caddy admin API.
--
-- This holds a SECRET (the admin auth header), so the table is locked down:
-- RLS is enabled with NO policies, meaning the anon/authenticated roles have
-- zero access. Only the service-role key (used exclusively on the server, in
-- lib/supabase/admin.ts) can read or write it, so the token never reaches the
-- browser.

create table if not exists public.caddy_settings (
  user_id     uuid        primary key references auth.users (id) on delete cascade,
  admin_url   text,                 -- e.g. http://127.0.0.1:2019
  auth_header text,                  -- optional Authorization header value (secret)
  updated_at  timestamptz not null default now()
);

-- Enabled, no policies => deny-all for anon/authenticated. Service role
-- bypasses RLS.
alter table public.caddy_settings enable row level security;

-- Service role already bypasses RLS; grant table privileges to be explicit.
grant all on public.caddy_settings to service_role;
