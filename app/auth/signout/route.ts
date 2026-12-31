import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolvePublicOrigin } from "@/lib/origin";

export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  // request.url is the container's internal address (e.g. 0.0.0.0:3000) behind a
  // proxy; resolve the public origin so we land on the real site root.
  const origin = resolvePublicOrigin((k) => request.headers.get(k));
  // 303 so the browser follows with a GET.
  return NextResponse.redirect(`${origin}/`, { status: 303 });
}
