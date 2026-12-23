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
