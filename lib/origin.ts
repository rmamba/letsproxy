// Resolve the app's public origin for building OAuth redirect URLs.
//
// Precedence (explicit config wins over inferred headers):
//   1. SITE_URL / NEXT_PUBLIC_SITE_URL  — what the operator set; authoritative.
//   2. X-Forwarded-Host (+ X-Forwarded-Proto, default https) from the proxy.
//   3. Host header.
//   4. http://localhost:3000 for local dev.
//
// Why config must win: a TLS-terminating proxy often forwards the app as
// X-Forwarded-Proto: http (the internal hop is plaintext). Trusting that would
// build an http:// redirect that fails to match an https:// allow-list entry in
// Supabase. SITE_URL removes that ambiguity.
export function resolvePublicOrigin(
  get: (name: string) => string | null | undefined,
): string {
  const configured = process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, "");

  const host = get("x-forwarded-host") ?? get("host");
  if (host) {
    const proto = get("x-forwarded-proto") ?? "https";
    return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}
