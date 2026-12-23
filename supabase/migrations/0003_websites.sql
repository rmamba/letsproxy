-- Websites (nginx server blocks).
-- Each row is a virtual host that proxies to an upstream by name. Fields map
-- 1:1 onto the nginx server/location directives generated later. Flexible
-- parts (request headers, extra path locations) are JSONB; they're validated
-- in the app before every write, so nothing unvalidated reaches the config.

create table if not exists public.websites (
  id                  uuid        primary key default gen_random_uuid(),
  user_id             uuid        not null default auth.uid()
                        references auth.users (id) on delete cascade,

  -- identity
  server_name         text        not null,            -- primary domain
  aliases             text[]      not null default '{}',-- extra server_names
  enabled             boolean     not null default true,
  http_redirect       boolean     not null default true,-- 80 -> 443 redirect
  template            text,                             -- e.g. 'ghost'

  -- default location "/"
  backend             text        not null,             -- upstream name
  proxy_pass_https    boolean     not null default false,-- http vs https to backend
  proxy_next_upstream text        not null
                        default 'error timeout invalid_header http_500 http_502 http_503 http_504',
  proxy_redirect      boolean     not null default false,-- false => "off"
  proxy_buffering     boolean     not null default false,-- false => "off"
  proxy_ssl_verify    boolean     not null default false,-- false => "off"

  -- common extras
  client_max_body_size text,                            -- e.g. '50m'
  proxy_read_timeout   text,                            -- e.g. '60s'
  websocket            boolean    not null default false,-- adds Upgrade/Connection

  proxy_set_header    jsonb       not null default '{}'::jsonb,  -- { "Host": "$host", ... }
  extra_locations     jsonb       not null default '[]'::jsonb,  -- [{ path, backend, backendPath }]

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (user_id, server_name)
);

create index if not exists websites_user_id_idx on public.websites (user_id);

-- RLS: owner-only.
alter table public.websites enable row level security;

create policy "websites: select own" on public.websites
  for select using (auth.uid() = user_id);
create policy "websites: insert own" on public.websites
  for insert with check (auth.uid() = user_id);
create policy "websites: update own" on public.websites
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "websites: delete own" on public.websites
  for delete using (auth.uid() = user_id);

-- Grants (same requirement as upstreams — RLS needs table-level access).
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.websites to authenticated;
