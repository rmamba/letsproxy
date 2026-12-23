"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Only allow relative, same-site redirect targets — blocks open-redirect
// attempts via ?next=//evil.com or absolute URLs.
function safePath(p: string | null | undefined): string {
  if (p && p.startsWith("/") && !p.startsWith("//")) return p;
  return "/dashboard";
}

// Initiates the Google OAuth flow on the server. The PKCE code verifier is
// stored in an httpOnly cookie by the server client; the browser only ever
// receives a redirect to Google. No provider tokens are requested.
export async function signInWithGoogle(formData: FormData) {
  const next = safePath(formData.get("next")?.toString());
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}`,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    redirect("/login?error=oauth");
  }

  redirect(data.url);
}
