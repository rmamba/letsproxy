-- Config templates: reusable fragments merged into a website's config.
-- A website references a template by name; at render time the template is
-- applied first and the website's own settings override it.
--
-- The template body is stored as JSONB in the same shape as the import file:
--   { "description": "...", "server": {...}, "location": {...},
--     "locations": { "/path/": ["directive ...;", ...] } }
-- Every value is validated in the app before write, so nothing unvalidated
-- reaches the generated config.

create table if not exists public.templates (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null default auth.uid()
                references auth.users (id) on delete cascade,
  name        text        not null,
  description text,
  config      jsonb       not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists templates_user_id_idx on public.templates (user_id);

alter table public.templates enable row level security;

create policy "templates: select own" on public.templates
  for select using (auth.uid() = user_id);
create policy "templates: insert own" on public.templates
  for insert with check (auth.uid() = user_id);
create policy "templates: update own" on public.templates
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "templates: delete own" on public.templates
  for delete using (auth.uid() = user_id);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.templates to authenticated;
