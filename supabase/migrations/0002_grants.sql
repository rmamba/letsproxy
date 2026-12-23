-- Table privileges for the Data API roles.
--
-- Enabling RLS and writing policies controls WHICH ROWS a user may touch,
-- but PostgREST still runs queries as the `authenticated` role, which needs
-- table-level GRANTs to reach the table at all. Without these you get
-- "permission denied for table ...". RLS then filters the rows.
--
-- Least privilege: only `authenticated` (logged-in users) gets access;
-- `anon` gets nothing, since upstreams are never managed while signed out.

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.upstreams to authenticated;
grant select, insert, update, delete on public.upstream_servers to authenticated;
