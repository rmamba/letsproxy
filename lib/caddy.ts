// Caddyfile generation from the same upstream + website (+ template) data.
//
// Caddy has no standalone named-upstream block: reverse_proxy takes backend
// addresses directly, so each website's backend name is resolved to its
// upstream's server addresses and inlined. Caddy also manages TLS and the
// HTTP->HTTPS redirect automatically, so there are no listen/ssl/redirect
// blocks. Template contributions are merged best-effort: headers, body size,
// timeouts, gzip and extra locations map cleanly; server-level TLS directives
// are surfaced as comments because Caddy handles TLS itself.

import type {
  UpstreamWithServers,
  Website,
  ResolvedTemplate,
} from "@/lib/nginx";

function caddyHeaderValue(v: string): string {
  const whole: Record<string, string> = {
    $host: "{host}",
    $http_host: "{host}",
    $remote_addr: "{remote_host}",
    $proxy_add_x_forwarded_for: "{http.request.header.X-Forwarded-For}",
    $http_referer: "{header.Referer}",
    $scheme: "{scheme}",
    $server_port: "{server_port}",
    $request_uri: "{uri}",
  };
  if (whole[v]) return whole[v];
  const m = v.match(/^\$http_([a-z_]+)$/);
  if (m) {
    const name = m[1]
      .split("_")
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join("-");
    return `{header.${name}}`;
  }
  if (v.startsWith("$")) return `{${v.slice(1)}}`;
  return v;
}

function caddySize(s: string | null): string | null {
  if (!s) return null;
  const m = s.match(/^(\d+)([kmg]?)$/i);
  if (!m) return s;
  const unit: Record<string, string> = { k: "KB", m: "MB", g: "GB", "": "B" };
  return m[1] + (unit[m[2].toLowerCase()] ?? "B");
}

// nginx durations are often bare seconds ("300"); Caddy needs a unit.
function caddyDuration(v: string): string {
  return /^\d+$/.test(v) ? `${v}s` : v;
}

type UpstreamMap = Map<string, UpstreamWithServers>;

// Look up a template location directive by name.
function tplDirective(
  template: ResolvedTemplate | undefined,
  name: string,
): string | undefined {
  return template?.locationDirectives.find(([k]) => k === name)?.[1];
}

function resolveAddresses(
  backend: string,
  w: Website,
  upstreams: UpstreamMap,
): string | null {
  const scheme = w.proxy_pass_https ? "https://" : "";
  const up = upstreams.get(backend);
  if (up) {
    if (up.servers.length === 0) return null; // named upstream with no servers
    return up.servers.map((s) => scheme + s.address).join(" ");
  }
  // Not a known upstream name: an imported extra location may point directly at
  // a host:port / IP. Dial it literally if it looks like an address (a bare
  // word is treated as a missing upstream, not an address).
  if (/^[A-Za-z0-9][A-Za-z0-9.\-_]*(:\d{1,5})?$/.test(backend) && /[.:]/.test(backend)) {
    return scheme + backend;
  }
  return null;
}

// Translate an nginx location path into a Caddy matcher. Returns the matcher
// token to use after handle/handle_path, an optional named-matcher line to
// emit first (for regex), and whether handle_path's prefix strip applies.
// Returns null for forms with no Caddy equivalent (nginx @named locations).
function caddyMatcher(
  rawPath: string,
  seq: number,
): { token: string; named?: string; canStrip: boolean } | null {
  const path = rawPath.trim();
  if (path.startsWith("@")) return null; // nginx internal named location

  let m = path.match(/^=\s*(\/\S*)$/); // = /exact
  if (m) return { token: m[1], canStrip: false };

  m = path.match(/^\^~\s*(\/\S*)$/); // ^~ /prefix
  if (m) return { token: m[1].endsWith("*") ? m[1] : m[1] + "*", canStrip: true };

  m = path.match(/^~(\*?)\s*(\S+)$/); // ~ regex  /  ~* regex (case-insensitive)
  if (m) {
    const pattern = (m[1] === "*" ? "(?i)" : "") + m[2];
    const name = `@loc${seq}`;
    return { token: name, named: `${name} path_regexp ${pattern}`, canStrip: false };
  }

  if (path.startsWith("/")) {
    return { token: path.endsWith("*") ? path : path + "*", canStrip: true };
  }
  return null;
}

function renderReverseProxy(
  backend: string,
  w: Website,
  upstreams: UpstreamMap,
  template: ResolvedTemplate | undefined,
  headers: [string, string][],
  indent: string,
): string[] {
  const addrs = resolveAddresses(backend, w, upstreams);
  if (!addrs) return [`${indent}# upstream "${backend}" has no servers defined`];

  const inner: string[] = [];
  // Passive health checks: a failed request marks the upstream unhealthy for
  // fail_duration, so dead backends drop out of rotation and their failures
  // are exposed via the admin API's /reverse_proxy/upstreams endpoint (which
  // powers the live status dots in the dashboard). With fail_duration unset
  // (Caddy's default) no failures are tracked at all.
  inner.push(`${indent}    fail_duration 30s`);
  for (const [name, value] of headers) {
    inner.push(`${indent}    header_up ${name} ${caddyHeaderValue(value)}`);
  }
  if (!w.proxy_buffering) inner.push(`${indent}    flush_interval -1`);

  const transport: string[] = [];
  if (w.proxy_pass_https && !w.proxy_ssl_verify) {
    transport.push(`${indent}        tls_insecure_skip_verify`);
  }
  const readTimeout =
    w.proxy_read_timeout ?? tplDirective(template, "proxy_read_timeout");
  if (readTimeout) {
    transport.push(`${indent}        read_timeout ${caddyDuration(readTimeout)}`);
  }
  const connectTimeout = tplDirective(template, "proxy_connect_timeout");
  if (connectTimeout) {
    transport.push(`${indent}        dial_timeout ${caddyDuration(connectTimeout)}`);
  }
  if (transport.length > 0) {
    inner.push(`${indent}    transport http {`, ...transport, `${indent}    }`);
  }

  if (inner.length === 0) return [`${indent}reverse_proxy ${addrs}`];
  return [`${indent}reverse_proxy ${addrs} {`, ...inner, `${indent}}`];
}

function renderSite(
  w: Website,
  upstreams: UpstreamMap,
  template?: ResolvedTemplate,
): string {
  const addresses = [w.server_name, ...(w.aliases ?? [])].join(" ");
  const lines: string[] = [];

  if (w.template) lines.push(`# template: ${w.template}`);
  if (!w.http_redirect) {
    lines.push("# NOTE: Caddy auto-redirects HTTP->HTTPS; original httpRedirect was false");
  }
  if (template && template.serverDirectives.length > 0) {
    lines.push(
      "# template server directives (TLS is managed by Caddy): " +
        template.serverDirectives.map(([k, v]) => `${k} ${v}`).join("; "),
    );
  }

  lines.push(`${addresses} {`);

  // Merge headers: template, then website (website wins). Caddy proxies
  // websockets automatically, so Upgrade/Connection are dropped.
  const hdr = new Map<string, string>();
  for (const [k, v] of Object.entries(template?.headers ?? {})) hdr.set(k, v);
  for (const [k, v] of Object.entries(w.proxy_set_header)) hdr.set(k, v);
  hdr.delete("Upgrade");
  hdr.delete("Connection");
  const headers = [...hdr.entries()];
  if (w.websocket) lines.push("    # websockets proxied automatically");

  if (tplDirective(template, "gzip") === "on") lines.push("    encode gzip");

  const size = caddySize(
    w.client_max_body_size ?? tplDirective(template, "client_max_body_size") ?? null,
  );
  if (size) lines.push("    request_body {", `        max_size ${size}`, "    }");

  // Whether any `handle` blocks are emitted. If so, the catch-all reverse_proxy
  // must itself be wrapped in `handle { }` — mixing a bare reverse_proxy with
  // handle blocks gives Caddy ambiguous routing (the catch-all can shadow the
  // specific handles, breaking e.g. an app's /rest/push websocket).
  let hasHandles = false;

  // Template raw extra locations -> handle blocks (headers translated).
  const websitePaths = new Set((w.extra_locations ?? []).map((l) => l.path));
  for (const tl of template?.extraLocations ?? []) {
    if (websitePaths.has(tl.path)) continue;
    const addrs = resolveAddresses(w.backend, w, upstreams);
    hasHandles = true;
    lines.push(`    handle ${tl.path}* {`);
    if (!addrs) {
      lines.push(`        # upstream "${w.backend}" has no servers defined`);
    } else {
      // Translate the template location's own directives — nothing is inferred
      // from the website settings here, so the template fully controls this
      // location. (Upgrade/Connection are dropped: Caddy proxies websockets
      // natively and streams the upgrade automatically.)
      const sub: string[] = [];
      const transport: string[] = [];
      for (const raw of tl.lines) {
        const line = raw.trim();
        const h = line.match(/^proxy_set_header\s+(\S+)\s+(.+);$/);
        const rt = line.match(/^proxy_read_timeout\s+([^\s;]+)\s*;?$/);
        if (h && h[1] !== "Upgrade" && h[1] !== "Connection") {
          sub.push(`            header_up ${h[1]} ${caddyHeaderValue(h[2])}`);
        } else if (rt) {
          transport.push(`                read_timeout ${caddyDuration(rt[1])}`);
        } else if (/^proxy_ssl_verify\s+off;?$/.test(line)) {
          // Only meaningful for a TLS upstream. In Caddy any tls_* option forces
          // TLS, so emitting this for a plain-HTTP upstream would (wrongly) make
          // Caddy speak HTTPS and break the connection. Match nginx, where
          // proxy_ssl_verify is a no-op on http:// upstreams.
          if (/(^|\s)https:\/\//.test(addrs)) {
            transport.push(`                tls_insecure_skip_verify`);
          }
        } else if (/^proxy_buffering\s+off;?$/.test(line)) {
          sub.push(`            flush_interval -1`);
        }
      }
      if (transport.length > 0) {
        sub.push(`            transport http {`, ...transport, `            }`);
      }
      if (sub.length > 0) {
        lines.push(`        reverse_proxy ${addrs} {`, ...sub, "        }");
      } else {
        lines.push(`        reverse_proxy ${addrs}`);
      }
    }
    lines.push("    }");
  }

  // Website structured extra locations. nginx location paths can be prefixes,
  // exact (`= /x`), regex (`~`/`~*`) or named (`@x`); translate each to the
  // equivalent Caddy matcher.
  let matcherSeq = 0;
  for (const loc of w.extra_locations ?? []) {
    const m = caddyMatcher(loc.path, matcherSeq);
    if (!m) {
      lines.push(`    # location "${loc.path}" has no Caddy equivalent — skipped`);
      continue;
    }
    if (m.named) {
      matcherSeq++;
      lines.push(`    ${m.named}`);
    }
    hasHandles = true;
    const stripPrefix = m.canStrip && loc.backendPath === "/";
    const directive = stripPrefix ? "handle_path" : "handle";
    lines.push(`    ${directive} ${m.token} {`);
    if (!stripPrefix && loc.backendPath && loc.backendPath !== "") {
      lines.push(`        # nginx proxied to path ${loc.backendPath} — verify rewrite if needed`);
    }
    lines.push(
      ...renderReverseProxy(loc.backend, w, upstreams, template, headers, "        "),
    );
    lines.push("    }");
  }

  // catch-all "/". When handle blocks exist, wrap it in `handle { }` so every
  // route is a handle (no bare-directive/handle mixing).
  if (hasHandles) {
    lines.push("    handle {");
    lines.push(...renderReverseProxy(w.backend, w, upstreams, template, headers, "        "));
    lines.push("    }");
  } else {
    lines.push(...renderReverseProxy(w.backend, w, upstreams, template, headers, "    "));
  }
  lines.push("}");

  return lines.join("\n");
}

export function renderCaddyfile(
  upstreamList: UpstreamWithServers[],
  websites: Website[],
  templates?: Map<string, ResolvedTemplate>,
): string {
  const upstreams: UpstreamMap = new Map(upstreamList.map((u) => [u.name, u]));
  const enabled = websites.filter((w) => w.enabled);
  const disabled = websites.filter((w) => !w.enabled);

  if (websites.length === 0) return "# No websites defined yet.";

  const resolve = (w: Website) =>
    w.template ? templates?.get(w.template) : undefined;

  const header =
    "# Caddyfile generated by Let's Proxy\n" +
    "# TLS certificates and HTTP->HTTPS redirects are handled automatically.\n";

  const blocks =
    enabled.length > 0
      ? enabled.map((w) => renderSite(w, upstreams, resolve(w))).join("\n\n")
      : "# No enabled websites.";

  const footer =
    disabled.length > 0
      ? `\n\n# ${disabled.length} disabled site(s) not rendered: ` +
        disabled.map((w) => w.server_name).join(", ")
      : "";

  return `${header}\n${blocks}${footer}`;
}
