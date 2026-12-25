import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildConfigs } from "@/lib/config";
import { rateLimit, type RateResult } from "@/lib/rate-limit";

// Limits (fixed window). Per-IP caps blind key-guessing; per-key caps a valid
// client. Both are intentionally generous for config polling.
const IP_LIMIT = 30; // requests
const KEY_LIMIT = 120;
const WINDOW_MS = 60_000; // per minute

function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function tooMany(r: RateResult): NextResponse {
  return NextResponse.json(
    { error: "Rate limit exceeded. Slow down." },
    {
      status: 429,
      headers: {
        "Retry-After": String(r.retryAfterSec),
        "X-RateLimit-Limit": String(r.limit),
        "X-RateLimit-Remaining": String(r.remaining),
      },
    },
  );
}

// This endpoint is for servers/scripts, not browsers: it authenticates with an
// API key (never a session) and returns the raw config as text/plain.
//
// There is intentionally NO unauthenticated access — the config exposes
// internal hosts, ports and backend topology, so an open endpoint would leak
// infrastructure. A key is required for both GET and POST; a GET with the key
// in a header is still a one-liner from any server.

export const dynamic = "force-dynamic";

function extractKey(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7).trim();
  const x = req.headers.get("x-api-key");
  if (x) return x.trim();
  return null;
}

async function handle(
  req: Request,
  format: string,
): Promise<NextResponse | Response> {
  if (format !== "caddy" && format !== "nginx") {
    return NextResponse.json(
      { error: "Unknown format. Use /api/config/caddy or /api/config/nginx." },
      { status: 404 },
    );
  }

  // Per-IP limit first, so invalid-key guessing is throttled before any work.
  const ipLimit = rateLimit(`ip:${clientIp(req)}`, IP_LIMIT, WINDOW_MS);
  if (!ipLimit.ok) return tooMany(ipLimit);

  const key = extractKey(req);
  if (!key) {
    return NextResponse.json(
      { error: "Missing API key. Send 'Authorization: Bearer <key>'." },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } },
    );
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json(
      { error: "Server not configured for the config API." },
      { status: 503 },
    );
  }

  const hash = crypto.createHash("sha256").update(key).digest("hex");
  const { data: owner } = await admin
    .from("caddy_settings")
    .select("user_id, admin_config")
    .eq("api_key_hash", hash)
    .maybeSingle();

  if (!owner) {
    return NextResponse.json({ error: "Invalid API key." }, { status: 401 });
  }

  // Per-key limit, keyed by the hash (not the raw key).
  const keyLimit = rateLimit(`key:${hash}`, KEY_LIMIT, WINDOW_MS);
  if (!keyLimit.ok) return tooMany(keyLimit);

  const configs = await buildConfigs(admin, owner.user_id as string, {
    adminConfig: (owner.admin_config as string | null) ?? null,
  });
  const text = format === "caddy" ? configs.caddy : configs.nginx;

  const headers: Record<string, string> = {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };

  // Self-diagnostic: if no websites came back, say why. your_sites counts rows
  // for the key's owner; service_sees_rows probes whether the service-role
  // client can read the table at all (i.e. whether RLS bypass is working).
  //   your_sites>0            -> fine
  //   your_sites=0, sees=true -> user_id mismatch (key belongs to another account)
  //   your_sites=0, sees=false-> service key isn't bypassing RLS (wrong key)
  if (configs.caddy.includes("# No websites defined yet.")) {
    const [{ count: yours }, { count: any, error: anyErr }] = await Promise.all([
      admin
        .from("websites")
        .select("id", { count: "exact", head: true })
        .eq("user_id", owner.user_id as string),
      admin.from("websites").select("id", { count: "exact", head: true }),
    ]);
    const sees = anyErr ? "false(error)" : String((any ?? 0) > 0);
    headers["X-LetsProxy-Diag"] = `your_sites=${yours ?? 0}; service_sees_rows=${sees}`;
  }

  return new Response(text, { status: 200, headers });
}

export async function GET(
  req: Request,
  { params }: { params: { format: string } },
) {
  return handle(req, params.format);
}

export async function POST(
  req: Request,
  { params }: { params: { format: string } },
) {
  return handle(req, params.format);
}
