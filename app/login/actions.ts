"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolvePublicOrigin } from "@/lib/origin";

// Initiates the Google OAuth flow on the server. The PKCE code verifier is
// stored in an httpOnly cookie by the server client; the browser only ever
// receives a redirect to Google. No provider tokens are requested.
export async function signInWithGoogle(_formData: FormData) {
  const h = await headers();
  const site = resolvePublicOrigin((k) => h.get(k));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      // Bare path, no query string — matches a Supabase redirect-URL allow-list
      // entry (e.g. https://your-domain/auth/callback) cleanly. The callback
      // sends the user to /dashboard after exchanging the code.
      redirectTo: `${site}/auth/callback`,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    redirect("/login?error=oauth");
  }

  redirect(data.url);
}
