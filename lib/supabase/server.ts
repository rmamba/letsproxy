import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseUrl, supabaseAnonKey } from "@/lib/env";

type CookieToSet = { name: string; value: string; options: CookieOptions };

// Server-side Supabase client. Reads/writes the session cookie.
// In Server Components cookie writes are no-ops (handled by middleware),
// which is why setAll is wrapped in try/catch.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl(), supabaseAnonKey(), {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component — safe to ignore; the
            // middleware refreshes the session cookie on navigation.
          }
        },
      },
    },
  );
}
