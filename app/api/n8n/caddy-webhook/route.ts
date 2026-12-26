import { NextResponse } from "next/server";
import { caddyWebhookWorkflow } from "@/lib/n8n/caddy-webhook";

// Public, read-only: the n8n workflow template. Point n8n's "Import from URL"
// at this endpoint to always get the latest version. No secrets are included —
// the user fills the Caddy URL and webhook secret in after import.
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(caddyWebhookWorkflow, {
    headers: {
      "Content-Disposition": 'inline; filename="letsproxy-caddy.n8n.json"',
      "Cache-Control": "public, max-age=300",
    },
  });
}
