// n8n workflow template: receive a Let's Proxy webhook push, verify its
// HMAC-SHA256 signature, and POST the Caddyfile to an internal Caddy admin API.
//
// Served at /api/n8n/caddy-webhook so users can "Import from URL" in n8n and
// always get the latest version. The secret and Caddy URL are NOT baked in —
// they're placeholders the user edits in the "Verify & prepare" Code node after
// import, so the template is safe to share publicly.
//
// Contract (must match app/dashboard/settings/actions.ts -> pushToWebhook):
//   POST JSON  { caddyfile, nginx, generatedAt }
//   Header     X-LetsProxy-Signature: sha256=<hex HMAC-SHA256 of the raw body>

const verifyCode = `// ===== EDIT THESE TWO LINES AFTER IMPORT =====
const CADDY_ADMIN_URL = 'http://127.0.0.1:2019'; // internal Caddy admin API base URL
const WEBHOOK_SECRET  = 'CHANGE_ME';             // must match the secret in Let's Proxy -> Settings
// =============================================

const wh = $input.first().json;
const b = wh.body ?? {};

// Rebuild the exact string Let's Proxy signed: same keys, same order.
const signedBody = JSON.stringify({
  caddyfile: b.caddyfile,
  nginx: b.nginx,
  generatedAt: b.generatedAt,
});

const headers = wh.headers ?? {};
const receivedSignature = headers['x-letsproxy-signature'] ?? '';

return [{
  json: {
    signedBody,
    caddyfile: b.caddyfile ?? '',
    caddyAdminUrl: CADDY_ADMIN_URL,
    webhookSecret: WEBHOOK_SECRET,
    receivedSignature,
  },
}];`;

export const caddyWebhookWorkflow = {
  name: "Let's Proxy → Caddy (internal push)",
  nodes: [
    {
      parameters: {
        httpMethod: "POST",
        path: "letsproxy-caddy",
        responseMode: "responseNode",
        options: {},
      },
      id: "11111111-1111-4111-8111-111111111111",
      name: "Webhook",
      type: "n8n-nodes-base.webhook",
      typeVersion: 2,
      position: [240, 300],
      webhookId: "letsproxy-caddy",
    },
    {
      parameters: { jsCode: verifyCode },
      id: "22222222-2222-4222-8222-222222222222",
      name: "Verify & prepare",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [460, 300],
    },
    {
      parameters: {
        action: "hmac",
        type: "SHA256",
        value: "={{ $json.signedBody }}",
        dataPropertyName: "computedHmac",
        secret: "={{ $json.webhookSecret }}",
        encoding: "hex",
      },
      id: "33333333-3333-4333-8333-333333333333",
      name: "HMAC",
      type: "n8n-nodes-base.crypto",
      typeVersion: 1,
      position: [680, 300],
    },
    {
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
          combinator: "and",
          conditions: [
            {
              id: "sig-check",
              leftValue: "={{ 'sha256=' + $json.computedHmac }}",
              rightValue: "={{ $json.receivedSignature }}",
              operator: { type: "string", operation: "equals" },
            },
          ],
        },
        options: {},
      },
      id: "44444444-4444-4444-8444-444444444444",
      name: "Valid signature?",
      type: "n8n-nodes-base.if",
      typeVersion: 2,
      position: [900, 300],
    },
    {
      parameters: {
        method: "POST",
        url: "={{ $json.caddyAdminUrl }}/load",
        sendHeaders: true,
        headerParameters: {
          parameters: [{ name: "Origin", value: "={{ $json.caddyAdminUrl }}" }],
        },
        sendBody: true,
        contentType: "raw",
        rawContentType: "text/caddyfile",
        body: "={{ $json.caddyfile }}",
        options: {},
      },
      id: "55555555-5555-4555-8555-555555555555",
      name: "Push to Caddy",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      position: [1140, 200],
    },
    {
      parameters: {
        respondWith: "json",
        responseBody: '={{ { "ok": true } }}',
        options: { responseCode: 200 },
      },
      id: "66666666-6666-4666-8666-666666666666",
      name: "Respond OK",
      type: "n8n-nodes-base.respondToWebhook",
      typeVersion: 1,
      position: [1360, 200],
    },
    {
      parameters: {
        respondWith: "json",
        responseBody: '={{ { "error": "invalid signature" } }}',
        options: { responseCode: 401 },
      },
      id: "77777777-7777-4777-8777-777777777777",
      name: "Respond 401",
      type: "n8n-nodes-base.respondToWebhook",
      typeVersion: 1,
      position: [1140, 420],
    },
  ],
  connections: {
    Webhook: { main: [[{ node: "Verify & prepare", type: "main", index: 0 }]] },
    "Verify & prepare": { main: [[{ node: "HMAC", type: "main", index: 0 }]] },
    HMAC: { main: [[{ node: "Valid signature?", type: "main", index: 0 }]] },
    "Valid signature?": {
      main: [
        [{ node: "Push to Caddy", type: "main", index: 0 }],
        [{ node: "Respond 401", type: "main", index: 0 }],
      ],
    },
    "Push to Caddy": { main: [[{ node: "Respond OK", type: "main", index: 0 }]] },
  },
  active: false,
  settings: { executionOrder: "v1" },
  pinData: {},
  meta: { templateCredsSetupCompleted: true },
} as const;
