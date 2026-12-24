// Runtime environment access.
//
// These values are only ever read server-side (the Supabase server/middleware/
// admin clients, server actions, the config API). None reach the browser, so
// they don't need the NEXT_PUBLIC_ prefix and can be provided at container
// start rather than baked at build time — which keeps the Docker image generic.
//
// For backward compatibility we also accept the old NEXT_PUBLIC_ names, so an
// image built with those as build args still works.

export function supabaseUrl(): string {
  return (
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
  );
}

export function supabaseAnonKey(): string {
  return (
    process.env.SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    ""
  );
}

export function siteUrl(): string {
  return (
    process.env.SITE_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000"
  );
}
