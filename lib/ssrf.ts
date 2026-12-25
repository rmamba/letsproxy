// SSRF guard for operator-controlled, multi-tenant (shared hosting) setups.
//
// The server makes outbound requests to two tenant-supplied URLs: the Caddy
// admin endpoint and the webhook. On shared hosting a tenant could point those
// at loopback, link-local (cloud metadata) or private ranges to reach things
// the server shouldn't. This blocklist, configured by the OPERATOR via env
// (never by tenants), rejects such targets.
//
// Env:
//   BLOCK_PRIVATE_NETWORKS=true   block loopback/link-local/private/ULA ranges
//   BLOCKED_CIDRS=cidr,cidr,...   extra CIDRs or bare IPs to block
//   SSRF_ALLOW_HOSTS=host,host:port,...  exact hostnames that bypass the check
//
// Default (nothing set) = no blocking, so single-tenant self-host with a
// 127.0.0.1 admin keeps working. Enable it on shared/multi-tenant deployments.

import net from "node:net";
import dns from "node:dns/promises";

const PRIVATE_V4 = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10", // CGNAT
  "127.0.0.0/8",
  "169.254.0.0/16", // link-local incl. 169.254.169.254 metadata
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
];
const PRIVATE_V6 = [
  "::1/128",
  "fc00::/7", // unique local
  "fe80::/10", // link-local
  // NB: do not add ::ffff:0:0/96 here — net.BlockList maps IPv4 into that
  // range, so it would match every IPv4 address. IPv4-mapped literals are
  // normalized to plain IPv4 before checking instead (see assertUrlAllowed).
];

function addCidr(list: net.BlockList, cidr: string) {
  const [addr, prefixRaw] = cidr.split("/");
  const fam = net.isIPv6(addr) ? "ipv6" : "ipv4";
  if (prefixRaw === undefined) {
    list.addAddress(addr, fam);
  } else {
    list.addSubnet(addr, Number(prefixRaw), fam);
  }
}

// Built once per process from env.
let cached: { list: net.BlockList | null; allow: Set<string> } | null = null;

function config() {
  if (cached) return cached;
  const list = new net.BlockList();
  let any = false;

  if (process.env.BLOCK_PRIVATE_NETWORKS === "true") {
    for (const c of [...PRIVATE_V4, ...PRIVATE_V6]) {
      try {
        addCidr(list, c);
        any = true;
      } catch {
        /* ignore malformed */
      }
    }
  }
  for (const c of (process.env.BLOCKED_CIDRS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)) {
    try {
      addCidr(list, c);
      any = true;
    } catch {
      /* ignore malformed */
    }
  }

  const allow = new Set(
    (process.env.SSRF_ALLOW_HOSTS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

  cached = { list: any ? list : null, allow };
  return cached;
}

// Resolve a bare host/IP and check every resolved address against the list.
async function checkResolvedHost(
  bare: string,
  display: string,
): Promise<string | null> {
  const { list } = config();
  if (!list) return null;

  let ips: string[];
  if (net.isIP(bare)) {
    ips = [bare];
  } else {
    try {
      const recs = await dns.lookup(bare, { all: true });
      ips = recs.map((r) => r.address);
    } catch {
      return `Couldn't resolve host "${display}".`;
    }
  }
  if (ips.length === 0) return `Couldn't resolve host "${display}".`;

  for (const raw of ips) {
    // Normalize an IPv4-mapped IPv6 literal (::ffff:a.b.c.d) to plain IPv4 so
    // it's checked against the IPv4 ranges, not treated as unrestricted IPv6.
    const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(raw);
    const ip = m ? m[1] : raw;
    const type = net.isIPv6(ip) ? "ipv6" : "ipv4";
    if (list.check(ip, type)) {
      return `"${display}" resolves to a blocked address (${ip}).`;
    }
  }
  return null;
}

// Returns an error string if the URL is blocked, or null if allowed.
// Resolves hostnames so a name pointing at a private IP is still caught.
export async function assertUrlAllowed(urlStr: string): Promise<string | null> {
  const { list, allow } = config();
  if (!list) return null; // guard disabled

  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return "Invalid URL.";
  }

  const host = url.hostname.toLowerCase();
  if (allow.has(host) || allow.has(host + ":" + url.port)) return null;

  const bare = host.startsWith("[") ? host.slice(1, -1) : host;
  return checkResolvedHost(bare, url.hostname);
}

// Check a bare host or IP (e.g. an upstream server's host part).
export async function assertHostAllowed(
  hostRaw: string,
): Promise<string | null> {
  const { list, allow } = config();
  if (!list) return null;
  const host = hostRaw.toLowerCase();
  if (allow.has(host)) return null;
  const bare = host.startsWith("[") ? host.slice(1, -1) : host;
  return checkResolvedHost(bare, hostRaw);
}

// Check an upstream address: host, host:port, [ipv6], or [ipv6]:port.
export async function assertAddressAllowed(
  address: string,
): Promise<string | null> {
  const a = address.trim();
  let host = a;
  if (a.startsWith("[")) {
    const close = a.indexOf("]");
    host = close === -1 ? a.slice(1) : a.slice(1, close);
  } else {
    const idx = a.lastIndexOf(":");
    // host:port only when there's a single colon (IPv4/hostname); otherwise
    // it's a bare IPv6 literal.
    if (idx !== -1 && a.indexOf(":") === idx) host = a.slice(0, idx);
  }
  return assertHostAllowed(host);
}
