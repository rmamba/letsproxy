import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/env";
import { originFromHeaders } from "@/lib/origin";

// Only allow relative, same-site redirect targets.
function safePath(p: string | null): string {
  if (p && p.startsWith("/") && !p.startsWith("//")) return p;
  return "/dashboard";
}

// Google redirects back here with ?code=... . We exchange it for a Supabase
// session (set as an httpOnly cookie) and send the user on. No provider
// tokens are read or stored — Google is used only to confirm identity.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  // request.url is the internal host behind a proxy; use the forwarded origin.
  const origin = originFromHeaders((k) => request.headers.get(k), siteUrl());
  const code = searchParams.get("code");
  const next = safePath(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  return NextResponse.redirect(`${origin}${next}`);
}
