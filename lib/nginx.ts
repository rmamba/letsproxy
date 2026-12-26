// Types, validation, and nginx rendering for upstreams.
//
// Everything a user types here will eventually be emitted into an nginx
// config file. nginx config is whitespace/brace structured, so an
// unvalidated value like `foo; } evil_directive; upstream x {` would let a
// user inject arbitrary directives. We defend with strict allow-list
// validation at the input boundary (server actions call these) AND escape
// nothing downstream is relied upon — the allow-lists below only permit
// characters that are already safe inside an nginx config.

export type UpstreamServer = {
  id: string;
  upstream_id: string;
  address: string;
  weight: number | null;
  created_at: string;
};

export type Upstream = {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

export type UpstreamWithServers = Upstream & { servers: UpstreamServer[] };

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

// --- Upstream name -------------------------------------------------------
// nginx upstream names are used as `upstream <name> { }` and referenced by
// `proxy_pass http://<name>`. nginx allows letters, digits, hyphens and
// underscores; names are case-sensitive, so we preserve case. The charset is
// still injection-safe (no braces, semicolons, whitespace, or dots).
const NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{1,62}$/;

export function validateUpstreamName(raw: string): ValidationResult<string> {
  const name = raw.trim();
  if (!name) return { ok: false, error: "Enter a name." };
  if (!NAME_RE.test(name)) {
    return {
      ok: false,
      error:
        "Use 2–63 chars: start with a letter, then letters, numbers, hyphens, or underscores.",
    };
  }
  return { ok: true, value: name };
}

// --- Server address ------------------------------------------------------
// Accept `host:port` or bare `host`. host is an IPv4 address, a bracketed
// IPv6 address, or a DNS hostname. This deliberately rejects schemes,
// paths, spaces, semicolons, and braces.
const LABEL = "[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?";
const HOSTNAME_RE = new RegExp(`^${LABEL}(?:\\.${LABEL})*$`);
const IPV4_RE =
  /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6_RE = /^[0-9a-fA-F:]+$/; // inside brackets; loose but brace/semicolon-free

export type ParsedAddress = { host: string; port: number | null };

export function validateServerAddress(
  raw: string,
): ValidationResult<ParsedAddress> {
  const input = raw.trim();
  if (!input) return { ok: false, error: "Enter a server address." };
  if (/[;{}\s#'"\\]/.test(input)) {
    return { ok: false, error: "Address contains invalid characters." };
  }

  let host = input;
  let portStr: string | null = null;

  if (input.startsWith("[")) {
    // [IPv6](:port)?
    const close = input.indexOf("]");
    if (close === -1) return { ok: false, error: "Unclosed IPv6 bracket." };
    const inner = input.slice(1, close);
    if (!IPV6_RE.test(inner) || !inner.includes(":")) {
      return { ok: false, error: "Invalid IPv6 address." };
    }
    const rest = input.slice(close + 1);
    if (rest) {
      if (!rest.startsWith(":")) {
        return { ok: false, error: "Expected :port after ]." };
      }
      portStr = rest.slice(1);
    }
    host = `[${inner}]`;
  } else {
    const idx = input.lastIndexOf(":");
    if (idx !== -1 && !input.slice(idx + 1).includes(":")) {
      host = input.slice(0, idx);
      portStr = input.slice(idx + 1);
    }
    // If it looks like a dotted-numeric address, hold it to IPv4 rules
    // rather than letting a bad IP (e.g. 999.1.1.1) pass as a "hostname".
    const looksNumeric = /^[\d.]+$/.test(host);
    if (looksNumeric) {
      if (!IPV4_RE.test(host)) {
        return { ok: false, error: "Invalid IP address." };
      }
    } else if (!HOSTNAME_RE.test(host)) {
      return { ok: false, error: "Invalid host or IP address." };
    }
  }

  let port: number | null = null;
  if (portStr !== null) {
    if (!/^\d{1,5}$/.test(portStr)) {
      return { ok: false, error: "Port must be a number." };
    }
    port = Number(portStr);
    if (port < 1 || port > 65535) {
      return { ok: false, error: "Port must be between 1 and 65535." };
    }
  }

  return { ok: true, value: { host, port } };
}

// Canonical string stored in the DB and emitted to nginx.
export function formatAddress({ host, port }: ParsedAddress): string {
  return port === null ? host : `${host}:${port}`;
}

export function validateWeight(
  raw: string | null | undefined,
): ValidationResult<number | null> {
  if (raw === null || raw === undefined || raw.trim() === "") {
    return { ok: true, value: null };
  }
  if (!/^\d{1,4}$/.test(raw.trim())) {
    return { ok: false, error: "Weight must be a whole number." };
  }
  const w = Number(raw.trim());
  if (w < 1 || w > 1000) {
    return { ok: false, error: "Weight must be between 1 and 1000." };
  }
  return { ok: true, value: w };
}

// --- Rendering -----------------------------------------------------------
// Renders what the stored data WILL become as nginx config. Values are
// already validated on write, so no escaping is required here; this is a
// faithful preview of the generated file.
export function renderUpstreamBlock(u: UpstreamWithServers): string {
  const lines: string[] = [`upstream ${u.name} {`];
  if (u.servers.length === 0) {
    lines.push("    # no servers yet");
  } else {
    for (const s of u.servers) {
      const weight = s.weight ? ` weight=${s.weight}` : "";
      lines.push(`    server ${s.address}${weight};`);
    }
  }
  lines.push("}");
  return lines.join("\n");
}

export function renderNginxConfig(upstreams: UpstreamWithServers[]): string {
  if (upstreams.length === 0) {
    return "# No upstreams defined yet.";
  }
  return upstreams.map(renderUpstreamBlock).join("\n\n");
}

// --- Import --------------------------------------------------------------
// Parses the pasted JSON export, shaped as:
//   { "<name>": { "servers": [{ "address": "1.2.3.4", "port": "8080" }],
//                 "sticky": false } }
// Every name and address goes through the same validators as manual entry,
// so a malicious paste can't inject nginx directives. `sticky` is accepted
// but ignored for now (not part of the schema yet).
export type ParsedImportUpstream = { name: string; addresses: string[] };
export type ImportParse = {
  valid: ParsedImportUpstream[];
  invalid: { name: string; reason: string }[];
};

export function parseImport(raw: string): ValidationResult<ImportParse> {
  const text = raw.trim();
  if (!text) return { ok: false, error: "Paste some JSON to import." };

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "That isn't valid JSON." };
  }

  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    return {
      ok: false,
      error: 'Expected an object keyed by upstream name, e.g. { "api": { "servers": [...] } }.',
    };
  }

  const valid: ParsedImportUpstream[] = [];
  const invalid: { name: string; reason: string }[] = [];

  for (const [rawName, rawEntry] of Object.entries(data as Record<string, unknown>)) {
    const nameCheck = validateUpstreamName(rawName);
    if (!nameCheck.ok) {
      invalid.push({ name: rawName, reason: nameCheck.error });
      continue;
    }

    const entry = rawEntry as { servers?: unknown };
    const servers = entry?.servers;
    if (!Array.isArray(servers) || servers.length === 0) {
      invalid.push({ name: rawName, reason: "No servers listed." });
      continue;
    }

    const addresses: string[] = [];
    let serverError: string | null = null;
    for (const s of servers as Array<{ address?: unknown; port?: unknown }>) {
      const host = typeof s?.address === "string" ? s.address.trim() : "";
      const port =
        s?.port === undefined || s?.port === null ? "" : String(s.port).trim();
      const combined = port ? `${host}:${port}` : host;
      const addrCheck = validateServerAddress(combined);
      if (!addrCheck.ok) {
        serverError = `${combined || "(empty)"} — ${addrCheck.error}`;
        break;
      }
      addresses.push(formatAddress(addrCheck.value));
    }

    if (serverError) {
      invalid.push({ name: rawName, reason: serverError });
      continue;
    }

    valid.push({ name: nameCheck.value, addresses });
  }

  return { ok: true, value: { valid, invalid } };
}

// =========================================================================
// Websites (nginx server blocks)
// =========================================================================

export type WebsiteHeader = { name: string; value: string };
export type WebsiteExtraLocation = {
  path: string;
  backend: string;
  backendPath: string; // suffix after the backend, e.g. "/lpr" or "/"
};

export type Website = {
  id: string;
  user_id: string;
  server_name: string;
  aliases: string[];
  enabled: boolean;
  http_redirect: boolean;
  template: string | null;
  backend: string;
  proxy_pass_https: boolean;
  proxy_next_upstream: string;
  proxy_redirect: boolean;
  proxy_buffering: boolean;
  proxy_ssl_verify: boolean;
  client_max_body_size: string | null;
  proxy_read_timeout: string | null;
  websocket: boolean;
  proxy_set_header: Record<string, string>;
  extra_locations: WebsiteExtraLocation[];
  created_at: string;
  updated_at: string;
};

// --- Domain (server_name / alias) ---------------------------------------
// A hostname, optionally with a leading "*." wildcard. Rejects schemes,
// paths, ports, and anything brace/semicolon/space-bearing.
const DOMAIN_LABEL = "[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?";
const DOMAIN_RE = new RegExp(`^${DOMAIN_LABEL}(?:\\.${DOMAIN_LABEL})+$`);

export function validateDomain(raw: string): ValidationResult<string> {
  const d = raw.trim().toLowerCase();
  if (!d) return { ok: false, error: "Enter a domain." };
  const bare = d.startsWith("*.") ? d.slice(2) : d;
  if (/[;{}\s#'"\\/]/.test(d) || !DOMAIN_RE.test(bare)) {
    return { ok: false, error: `"${raw}" isn't a valid domain.` };
  }
  return { ok: true, value: d };
}

// --- Request header name/value ------------------------------------------
// Names are nginx tokens; values may hold nginx variables ($host) and
// strings but must not carry directive-breaking characters.
const HEADER_NAME_RE = /^[A-Za-z0-9-]{1,64}$/;

export function validateHeaderName(raw: string): ValidationResult<string> {
  const n = raw.trim();
  if (!HEADER_NAME_RE.test(n)) {
    return { ok: false, error: `Invalid header name "${raw}".` };
  }
  return { ok: true, value: n };
}

export function validateHeaderValue(raw: string): ValidationResult<string> {
  const v = raw.trim();
  if (!v) return { ok: false, error: "Header value is empty." };
  if (/[;{}\n\r#\\]/.test(v)) {
    return { ok: false, error: `Header value "${raw}" has invalid characters.` };
  }
  return { ok: true, value: v };
}

// --- Sizes / timeouts ----------------------------------------------------
export function validateSize(
  raw: string | null | undefined,
): ValidationResult<string | null> {
  const v = (raw ?? "").trim();
  if (!v) return { ok: true, value: null };
  if (!/^\d{1,6}[kKmMgG]?$/.test(v)) {
    return { ok: false, error: 'Use a size like "50m" or "1024k".' };
  }
  return { ok: true, value: v.toLowerCase() };
}

export function validateDuration(
  raw: string | null | undefined,
): ValidationResult<string | null> {
  const v = (raw ?? "").trim();
  if (!v) return { ok: true, value: null };
  if (!/^\d{1,6}(ms|s|m|h|d)?$/.test(v)) {
    return { ok: false, error: 'Use a duration like "60s" or "5m".' };
  }
  return { ok: true, value: v };
}

// proxy_next_upstream is a space-separated list of known tokens.
export function validateNextUpstream(raw: string): ValidationResult<string> {
  const v = raw.trim().replace(/\s+/g, " ");
  if (!v) return { ok: true, value: "off" };
  if (!/^[a-z0-9_ ]+$/.test(v)) {
    return { ok: false, error: "proxy_next_upstream has invalid tokens." };
  }
  return { ok: true, value: v };
}

// --- Directive validators (used by template import) ---------------------
// A single nginx directive value, e.g. "off", "60s", "shared:SSL:10m".
export function validateDirectiveValue(raw: string): ValidationResult<string> {
  const v = raw.trim();
  if (v === "") return { ok: true, value: "" };
  if (/[;{}\n\r#\\]/.test(v)) {
    return { ok: false, error: `Value "${raw}" has invalid characters.` };
  }
  return { ok: true, value: v };
}

// A directive NAME, e.g. "proxy_read_timeout".
const DIRECTIVE_NAME_RE = /^[a-z][a-z0-9_]*$/;
export function validateDirectiveName(raw: string): ValidationResult<string> {
  const n = raw.trim();
  if (!DIRECTIVE_NAME_RE.test(n)) {
    return { ok: false, error: `Invalid directive "${raw}".` };
  }
  return { ok: true, value: n };
}

// A full raw directive LINE from a template's extra location, e.g.
// `proxy_pass {{UPSTREAM}}/ticket/;`. The {{UPSTREAM}} placeholder is allowed;
// otherwise the line must be a single directive with no nested block, no
// extra semicolons, and no comment — so it can't inject anything.
export function validateDirectiveLine(raw: string): ValidationResult<string> {
  const line = raw.trim();
  if (!line) return { ok: false, error: "Empty directive." };
  const probe = line.replace(/\{\{UPSTREAM\}\}/g, "U");
  if (!/^[a-z][a-z0-9_]*(\s+[^;{}#\n\r]*)?;$/.test(probe)) {
    return { ok: false, error: `Unsafe directive line: "${raw}".` };
  }
  return { ok: true, value: line };
}

// --- Rendering -----------------------------------------------------------
// Values are validated on write, so no escaping is needed here — this is a
// faithful preview of the server block that will be generated.

// A template reduced to the pieces the renderer merges in. Produced by
// resolveTemplate() in lib/templates.ts.
export type ResolvedTemplate = {
  serverDirectives: [string, string][]; // server { } level
  locationDirectives: [string, string][]; // location / scalars (no headers)
  headers: Record<string, string>; // proxy_set_header map
  extraLocations: { path: string; lines: string[] }[]; // raw lines, {{UPSTREAM}} intact
};

function onOff(b: boolean): string {
  return b ? "on" : "off";
}

function buildLocation(
  indent: string,
  passTarget: string,
  directives: [string, string][],
  headers: [string, string][],
): string[] {
  const out: string[] = [`${indent}proxy_pass ${passTarget};`];
  for (const [k, v] of directives) out.push(`${indent}${k} ${v};`);
  for (const [name, value] of headers)
    out.push(`${indent}proxy_set_header ${name} ${value};`);
  return out;
}

export function renderWebsiteBlock(
  w: Website,
  template?: ResolvedTemplate,
): string {
  const names = [w.server_name, ...(w.aliases ?? [])].join(" ");
  const scheme = w.proxy_pass_https ? "https" : "http";
  const upstream = `${scheme}://${w.backend}`;

  // Merge location directives: template first, website overrides (Map keeps
  // template order and replaces values in place).
  const loc = new Map<string, string>();
  for (const [k, v] of template?.locationDirectives ?? []) loc.set(k, v);
  loc.set("proxy_next_upstream", w.proxy_next_upstream);
  loc.set("proxy_redirect", onOff(w.proxy_redirect));
  loc.set("proxy_buffering", onOff(w.proxy_buffering));
  loc.set("proxy_ssl_verify", onOff(w.proxy_ssl_verify));
  if (w.proxy_read_timeout) loc.set("proxy_read_timeout", w.proxy_read_timeout);
  if (w.client_max_body_size)
    loc.set("client_max_body_size", w.client_max_body_size);
  if (w.websocket) loc.set("proxy_http_version", "1.1");
  const locDirectives = [...loc.entries()];

  // Merge headers: template, then websocket, then website overrides.
  const hdr = new Map<string, string>();
  for (const [k, v] of Object.entries(template?.headers ?? {})) hdr.set(k, v);
  if (w.websocket) {
    hdr.set("Upgrade", "$http_upgrade");
    hdr.set("Connection", '"upgrade"');
  }
  for (const [k, v] of Object.entries(w.proxy_set_header)) hdr.set(k, v);
  const headers = [...hdr.entries()];

  const lines: string[] = [];
  if (w.template) lines.push(`# template: ${w.template}`);

  if (w.http_redirect) {
    lines.push(
      "server {",
      "    listen 80;",
      `    server_name ${names};`,
      "    return 301 https://$host$request_uri;",
      "}",
      "",
    );
  }

  lines.push("server {");
  lines.push("    listen 443 ssl;");
  lines.push(`    server_name ${names};`);
  lines.push("    # TLS certificate managed automatically by Let's Proxy");
  for (const [k, v] of template?.serverDirectives ?? [])
    lines.push(`    ${k} ${v};`);

  // Template raw extra locations (skipped where the website defines the path).
  const websitePaths = new Set((w.extra_locations ?? []).map((l) => l.path));
  for (const tl of template?.extraLocations ?? []) {
    if (websitePaths.has(tl.path)) continue;
    lines.push("");
    lines.push(`    location ${tl.path} {`);
    for (const raw of tl.lines)
      lines.push(`        ${raw.replace(/\{\{UPSTREAM\}\}/g, upstream)}`);
    lines.push("    }");
  }

  // Website structured extra locations.
  for (const l of w.extra_locations ?? []) {
    const target = `${scheme}://${l.backend}${l.backendPath || ""}`;
    lines.push("");
    lines.push(`    location ${l.path} {`);
    lines.push(...buildLocation("        ", target, locDirectives, headers));
    lines.push("    }");
  }

  lines.push("");
  lines.push("    location / {");
  lines.push(...buildLocation("        ", upstream, locDirectives, headers));
  lines.push("    }");
  lines.push("}");

  return lines.join("\n");
}

export function renderWebsitesConfig(
  websites: Website[],
  templates?: Map<string, ResolvedTemplate>,
): string {
  const enabled = websites.filter((w) => w.enabled);
  const disabled = websites.filter((w) => !w.enabled);
  if (websites.length === 0) return "# No websites defined yet.";

  const resolve = (w: Website) =>
    w.template ? templates?.get(w.template) : undefined;

  const parts: string[] = [];
  if (enabled.length === 0) {
    parts.push("# No enabled websites.");
  } else {
    parts.push(enabled.map((w) => renderWebsiteBlock(w, resolve(w))).join("\n\n"));
  }
  if (disabled.length > 0) {
    parts.push(
      `\n# ${disabled.length} disabled site(s) not rendered: ` +
        disabled.map((w) => w.server_name).join(", "),
    );
  }
  return parts.join("\n");
}

// --- Website import ------------------------------------------------------
// Parses a frontends export, shaped like:
//   { "<domain>": { "enabled": true, "httpRedirect": true,
//       "location": { "proxy_pass": { "https": false, "backend": "api" },
//                     "proxy_next_upstream": "...", "proxy_redirect": false,
//                     "proxy_buffering": false, "proxy_ssl_verify": false,
//                     "proxy_set_header": { "Host": "$host", ... } },
//       "aliases": [...], "template": "ghost",
//       "locations": { "/lpr": ["proxy_pass http://lpr-api/lpr;", ...] } } }
// The raw directive arrays under "locations" are reduced to their proxy_pass
// target; everything is run through the same validators as the form.

const DEFAULT_NEXT_UPSTREAM =
  "error timeout invalid_header http_500 http_502 http_503 http_504";

export type ParsedImportWebsite = Omit<
  Website,
  "id" | "user_id" | "created_at" | "updated_at"
>;
export type WebsiteImportParse = {
  valid: ParsedImportWebsite[];
  invalid: { name: string; reason: string }[];
};

// A backend reference that's a literal dial address (host, host:port, IP[:port])
// rather than a named upstream. nginx allows proxy_pass to target these
// directly, and the generators dial them as-is.
const DIRECT_ADDRESS = /^[A-Za-z0-9][A-Za-z0-9.\-_]*(:\d{1,5})?$/;
function isDirectAddress(host: string): boolean {
  // Must look like an address, not a bare word: an IP, a dotted host, or a
  // host:port. A bare single label (e.g. "api") is treated as an upstream name.
  return DIRECT_ADDRESS.test(host) && (host.includes(":") || host.includes("."));
}

// Validate an nginx location path for import. Accepts the nginx location forms
// (prefix, `= exact`, `~`/`~*` regex, `^~` prefix-priority, `@named`) and only
// rejects characters that could break out of the generated config line.
export function validateLocationPath(raw: string): ValidationResult<string> {
  const path = String(raw).trim();
  if (!path) return { ok: false, error: "Location path is required." };
  if (path.length > 1024) {
    return { ok: false, error: `Location path "${path}" is too long.` };
  }
  if (/[{};#\n\r]/.test(path)) {
    return {
      ok: false,
      error: `Location path "${path}" contains an unsupported character ({ } ; # or a newline).`,
    };
  }
  const ok =
    path.startsWith("/") || // prefix
    /^=\s*\/\S*$/.test(path) || // = /exact
    /^\^~\s*\/\S*$/.test(path) || // ^~ /prefix
    /^~\*?\s*\S+$/.test(path) || // ~ regex / ~* regex
    /^@[A-Za-z0-9_-]+$/.test(path); // @named
  if (!ok) {
    return { ok: false, error: `Location path "${path}" is invalid.` };
  }
  return { ok: true, value: path };
}

// Pull {backend, backendPath} out of a raw `proxy_pass http://host/path;` line.
// The target may be a named upstream OR a direct host/host:port/IP address.
function parseProxyPassLines(
  lines: unknown,
): ValidationResult<{ backend: string; backendPath: string }> {
  if (!Array.isArray(lines)) return { ok: false, error: "not a directive list" };
  const line = lines.find(
    (l) => typeof l === "string" && /^\s*proxy_pass\s/.test(l),
  ) as string | undefined;
  if (!line) return { ok: false, error: "no proxy_pass directive" };

  const m = line.match(/^\s*proxy_pass\s+https?:\/\/([^/\s;]+)(\/[^\s;]*)?\s*;?\s*$/);
  if (!m) return { ok: false, error: "unparseable proxy_pass" };

  // Prefer a named upstream; otherwise accept a literal address.
  const named = validateUpstreamName(m[1]);
  let backend: string;
  if (named.ok) {
    backend = named.value;
  } else if (isDirectAddress(m[1])) {
    backend = m[1];
  } else {
    return {
      ok: false,
      error: `proxy_pass target "${m[1]}" isn't a valid upstream name or host:port address.`,
    };
  }

  // The parse regex already excludes whitespace and ';' from the path. Allow
  // everything else nginx permits (including capture vars like $1, parens,
  // etc.); only block characters that could break out of the generated line.
  const backendPath = m[2] ?? "";
  if (backendPath && /[{}#]/.test(backendPath)) {
    return {
      ok: false,
      error: `proxy_pass path "${backendPath}" contains an unsupported character ({ } or #).`,
    };
  }
  return { ok: true, value: { backend, backendPath } };
}

export function parseWebsiteImport(
  raw: string,
): ValidationResult<WebsiteImportParse> {
  const text = raw.trim();
  if (!text) return { ok: false, error: "Paste some JSON to import." };

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "That isn't valid JSON." };
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    return {
      ok: false,
      error: 'Expected an object keyed by domain, e.g. { "example.com": { ... } }.',
    };
  }

  const valid: ParsedImportWebsite[] = [];
  const invalid: { name: string; reason: string }[] = [];

  for (const [rawName, rawEntry] of Object.entries(
    data as Record<string, unknown>,
  )) {
    const dom = validateDomain(rawName);
    if (!dom.ok) {
      invalid.push({ name: rawName, reason: dom.error });
      continue;
    }

    const entry = rawEntry as {
      enabled?: unknown;
      httpRedirect?: unknown;
      template?: unknown;
      aliases?: unknown;
      location?: {
        proxy_pass?: { https?: unknown; backend?: unknown };
        proxy_next_upstream?: unknown;
        proxy_redirect?: unknown;
        proxy_buffering?: unknown;
        proxy_ssl_verify?: unknown;
        proxy_set_header?: Record<string, unknown>;
      };
      locations?: Record<string, unknown>;
    };

    const loc = entry?.location;
    const backendName = loc?.proxy_pass?.backend;
    if (typeof backendName !== "string") {
      invalid.push({ name: rawName, reason: "Missing location.proxy_pass.backend." });
      continue;
    }
    const backend = validateUpstreamName(backendName);
    if (!backend.ok) {
      invalid.push({ name: rawName, reason: `Backend: ${backend.error}` });
      continue;
    }

    // aliases
    const aliases: string[] = [];
    let aliasErr: string | null = null;
    if (Array.isArray(entry.aliases)) {
      for (const a of entry.aliases) {
        const ad = validateDomain(String(a));
        if (!ad.ok) {
          aliasErr = `Alias ${ad.error}`;
          break;
        }
        aliases.push(ad.value);
      }
    }
    if (aliasErr) {
      invalid.push({ name: rawName, reason: aliasErr });
      continue;
    }

    // headers
    const headers: Record<string, string> = {};
    let headerErr: string | null = null;
    const rawHeaders = loc?.proxy_set_header;
    if (rawHeaders && typeof rawHeaders === "object") {
      for (const [hn, hv] of Object.entries(rawHeaders)) {
        const n = validateHeaderName(hn);
        if (!n.ok) {
          headerErr = n.error;
          break;
        }
        const v = validateHeaderValue(String(hv));
        if (!v.ok) {
          headerErr = v.error;
          break;
        }
        headers[n.value] = v.value;
      }
    }
    if (headerErr) {
      invalid.push({ name: rawName, reason: headerErr });
      continue;
    }

    // next_upstream
    const nu = validateNextUpstream(
      typeof loc?.proxy_next_upstream === "string"
        ? loc.proxy_next_upstream
        : DEFAULT_NEXT_UPSTREAM,
    );
    if (!nu.ok) {
      invalid.push({ name: rawName, reason: nu.error });
      continue;
    }

    // template
    let template: string | null = null;
    if (typeof entry.template === "string" && entry.template) {
      if (!/^[A-Za-z0-9_-]{1,32}$/.test(entry.template)) {
        invalid.push({ name: rawName, reason: "Invalid template name." });
        continue;
      }
      template = entry.template;
    }

    // extra locations (raw directive arrays)
    const extraLocations: WebsiteExtraLocation[] = [];
    let locErr: string | null = null;
    if (entry.locations && typeof entry.locations === "object") {
      for (const [path, lines] of Object.entries(entry.locations)) {
        const vp = validateLocationPath(path);
        if (!vp.ok) {
          locErr = vp.error;
          break;
        }
        const pp = parseProxyPassLines(lines);
        if (!pp.ok) {
          locErr = `Location ${path}: ${pp.error}`;
          break;
        }
        extraLocations.push({
          path,
          backend: pp.value.backend,
          backendPath: pp.value.backendPath,
        });
      }
    }
    if (locErr) {
      invalid.push({ name: rawName, reason: locErr });
      continue;
    }

    valid.push({
      server_name: dom.value,
      aliases,
      enabled: entry.enabled !== false, // default true
      http_redirect: entry.httpRedirect !== false, // default true
      template,
      backend: backend.value,
      proxy_pass_https: loc?.proxy_pass?.https === true,
      proxy_next_upstream: nu.value,
      proxy_redirect: loc?.proxy_redirect === true,
      proxy_buffering: loc?.proxy_buffering === true,
      proxy_ssl_verify: loc?.proxy_ssl_verify === true,
      client_max_body_size: null,
      proxy_read_timeout: null,
      websocket: false,
      proxy_set_header: headers,
      extra_locations: extraLocations,
    });
  }

  return { ok: true, value: { valid, invalid } };
}
