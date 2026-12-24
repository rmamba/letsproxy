import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

// Service-role client. Bypasses RLS, so it must NEVER be imported into a
// client component or shipped to the browser — the `server-only` import above
// makes the build fail loudly if that happens.
//
// Used only for the deny-all caddy_settings table, which holds the Caddy admin
// secret. Everything else uses the anon key + RLS.
export function createAdminClient() {
  const url = supabaseUrl();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("MISSING_SERVICE_ROLE_KEY");
  }

  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
