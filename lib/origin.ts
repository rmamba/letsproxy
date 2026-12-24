// Resolve the app's public origin behind a reverse proxy.
//
// Next's request.url carries the internal host (e.g. 127.0.0.1:3000), so for
// building OAuth redirect URLs we prefer the forwarded headers the proxy sets.
// SITE_URL (via the fallback argument) is the explicit override; it still wins
// when no forwarded host is present.
//
// Note: the forwarded host is only trustworthy because the app sits behind your
// own Caddy/reverse proxy. Supabase additionally only redirects to URLs in its
// allow-list, so a spoofed host can't cause an open redirect.
export function originFromHeaders(
  get: (name: string) => string | null | undefined,
  fallback: string,
): string {
  const host = get("x-forwarded-host") ?? get("host");
  if (host) {
    const proto = get("x-forwarded-proto") ?? "https";
    return `${proto}://${host}`;
  }
  return fallback;
}
