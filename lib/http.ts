// fetch with an abort-based timeout, so a slow/hanging Caddy admin API or
// webhook endpoint can't make a server action hang indefinitely.

export const DEFAULT_TIMEOUT_MS = 10_000;

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function isTimeout(e: unknown): boolean {
  return (
    e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")
  );
}

// Normalize a fetch failure into a short, user-facing reason.
export function describeFetchError(e: unknown, timeoutMs = DEFAULT_TIMEOUT_MS): string {
  if (isTimeout(e)) return `timed out after ${Math.round(timeoutMs / 1000)}s`;
  return e instanceof Error ? e.message : "unknown error";
}
