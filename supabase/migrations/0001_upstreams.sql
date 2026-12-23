-- Upstreams and their backend servers.
-- An "upstream" is a named group of one or more server addresses — it maps
-- directly to an nginx `upstream { ... }` block generated later.

create extension if not exists pgcrypto;

create table if not exists public.upstreams (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  name       text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.upstream_servers (
  id          uuid        primary key default gen_random_uuid(),
  upstream_id uuid        not null references public.upstreams (id) on delete cascade,
  address     text        not null,
  weight      int,
  created_at  timestamptz not null default now()
);

create index if not exists upstream_servers_upstream_id_idx
  on public.upstream_servers (upstream_id);

-- RLS -----------------------------------------------------------------------
alter table public.upstreams        enable row level security;
alter table public.upstream_servers enable row level security;

create policy "upstreams: select own" on public.upstreams
  for select using (auth.uid() = user_id);
create policy "upstreams: insert own" on public.upstreams
  for insert with check (auth.uid() = user_id);
create policy "upstreams: update own" on public.upstreams
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "upstreams: delete own" on public.upstreams
  for delete using (auth.uid() = user_id);

create policy "servers: select via parent" on public.upstream_servers
  for select using (
    exists (select 1 from public.upstreams u
            where u.id = upstream_id and u.user_id = auth.uid())
  );
create policy "servers: insert via parent" on public.upstream_servers
  for insert with check (
    exists (select 1 from public.upstreams u
            where u.id = upstream_id and u.user_id = auth.uid())
  );
create policy "servers: update via parent" on public.upstream_servers
  for update using (
    exists (select 1 from public.upstreams u
            where u.id = upstream_id and u.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.upstreams u
            where u.id = upstream_id and u.user_id = auth.uid())
  );
create policy "servers: delete via parent" on public.upstream_servers
  for delete using (
    exists (select 1 from public.upstreams u
            where u.id = upstream_id and u.user_id = auth.uid())
  );

-- Grants -------------------------------------------------------------------
-- RLS controls which rows; these GRANTs give the `authenticated` role
-- table-level access (without them PostgREST returns "permission denied for
-- table"). RLS then filters to the user's own rows. Least privilege: `anon`
-- gets nothing, since upstreams are only managed while signed in.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.upstreams to authenticated;
grant select, insert, update, delete on public.upstream_servers to authenticated;
