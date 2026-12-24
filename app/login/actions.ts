"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/env";
import { originFromHeaders } from "@/lib/origin";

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
  // Prefer the real public origin from the proxy headers; SITE_URL is the
  // explicit override when there's no forwarded host.
  const h = await headers();
  const site = originFromHeaders((k) => h.get(k), siteUrl());

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${site}/auth/callback?next=${encodeURIComponent(next)}`,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    redirect("/login?error=oauth");
  }

  redirect(data.url);
}
