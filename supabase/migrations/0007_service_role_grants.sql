-- Grant the service_role access to the data tables.
--
-- The config API and the webhook push read these tables with the service-role
-- client (which bypasses RLS). On a Supabase project where default privileges
-- are not auto-granting (the same reason 0002 was needed for `authenticated`),
-- service_role has no table grants, so those reads fail with
-- "permission denied for table ..." and the generated config looks empty even
-- though the dashboard — which reads as `authenticated` — shows the data.
--
-- caddy_settings was already granted to service_role in 0005; this covers the
-- rest. Safe to run more than once.

grant usage on schema public to service_role;
grant all on public.upstreams        to service_role;
grant all on public.upstream_servers to service_role;
grant all on public.websites         to service_role;
grant all on public.templates        to service_role;
