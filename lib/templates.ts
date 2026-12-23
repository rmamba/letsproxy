// Config templates — reusable fragments merged into a website's config.
// Import validation and reduction to the ResolvedTemplate the renderer uses.

import {
  type ValidationResult,
  type ResolvedTemplate,
  validateDirectiveName,
  validateDirectiveValue,
  validateDirectiveLine,
  validateHeaderName,
  validateHeaderValue,
} from "@/lib/nginx";

// Build the name -> ResolvedTemplate map the renderers consume.
export function buildTemplateMap(
  rows: { name: string; config: TemplateConfig }[],
): Map<string, ResolvedTemplate> {
  return new Map(rows.map((r) => [r.name, resolveTemplate(r.config)]));
}

// Stored shape (JSONB) — mirrors the import file, minus the name key.
export type TemplateConfig = {
  description?: string;
  server?: Record<string, string>;
  location?: Record<string, string | null | Record<string, string>>;
  locations?: Record<string, string[]>;
};

export type Template = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  config: TemplateConfig;
  created_at: string;
  updated_at: string;
};

export const TEMPLATE_NAME_RE = /^[A-Za-z0-9_-]{1,32}$/;

const LOCATION_PATH_RE = /^\/[A-Za-z0-9/_.-]*$/;

// Reduce a stored config into what the renderer merges. Assumes the config was
// validated on import; defensively skips anything malformed.
export function resolveTemplate(config: TemplateConfig): ResolvedTemplate {
  const serverDirectives: [string, string][] = [];
  if (config.server) {
    for (const [k, v] of Object.entries(config.server)) {
      if (typeof v === "string") serverDirectives.push([k, v]);
    }
  }

  const locationDirectives: [string, string][] = [];
  let headers: Record<string, string> = {};
  if (config.location) {
    for (const [k, v] of Object.entries(config.location)) {
      if (k === "proxy_set_header" && v && typeof v === "object") {
        headers = v as Record<string, string>;
      } else if (typeof v === "string") {
        locationDirectives.push([k, v]);
      }
      // null => intentionally unset, skip
    }
  }

  const extraLocations: { path: string; lines: string[] }[] = [];
  if (config.locations) {
    for (const [path, lines] of Object.entries(config.locations)) {
      if (Array.isArray(lines)) {
        extraLocations.push({ path, lines: lines.map(String) });
      }
    }
  }

  return { serverDirectives, locationDirectives, headers, extraLocations };
}

// --- Import --------------------------------------------------------------
export type ParsedImportTemplate = {
  name: string;
  description: string | null;
  config: TemplateConfig;
};
export type TemplateImportParse = {
  valid: ParsedImportTemplate[];
  invalid: { name: string; reason: string }[];
};

export function validateTemplateConfig(
  raw: unknown,
): ValidationResult<TemplateConfig> {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Template body must be an object." };
  }
  const entry = raw as Record<string, unknown>;
  const config: TemplateConfig = {};

  if (typeof entry.description === "string") {
    config.description = entry.description;
  }

  // server { } directives
  if (entry.server !== undefined) {
    if (typeof entry.server !== "object" || entry.server === null) {
      return { ok: false, error: "server must be an object." };
    }
    const server: Record<string, string> = {};
    for (const [k, v] of Object.entries(entry.server as Record<string, unknown>)) {
      const n = validateDirectiveName(k);
      if (!n.ok) return { ok: false, error: n.error };
      const val = validateDirectiveValue(String(v));
      if (!val.ok) return { ok: false, error: val.error };
      server[n.value] = val.value;
    }
    config.server = server;
  }

  // location { } — scalars + a proxy_set_header map
  if (entry.location !== undefined) {
    if (typeof entry.location !== "object" || entry.location === null) {
      return { ok: false, error: "location must be an object." };
    }
    const location: Record<string, string | null | Record<string, string>> = {};
    for (const [k, v] of Object.entries(
      entry.location as Record<string, unknown>,
    )) {
      if (k === "proxy_set_header") {
        if (typeof v !== "object" || v === null) {
          return { ok: false, error: "proxy_set_header must be an object." };
        }
        const headers: Record<string, string> = {};
        for (const [hn, hv] of Object.entries(v as Record<string, unknown>)) {
          const n = validateHeaderName(hn);
          if (!n.ok) return { ok: false, error: n.error };
          const val = validateHeaderValue(String(hv));
          if (!val.ok) return { ok: false, error: val.error };
          headers[n.value] = val.value;
        }
        location.proxy_set_header = headers;
        continue;
      }
      const n = validateDirectiveName(k);
      if (!n.ok) return { ok: false, error: n.error };
      if (v === null) {
        location[n.value] = null;
      } else {
        const val = validateDirectiveValue(String(v));
        if (!val.ok) return { ok: false, error: val.error };
        location[n.value] = val.value;
      }
    }
    config.location = location;
  }

  // locations { "/path/": [ raw directive lines ] }
  if (entry.locations !== undefined) {
    if (typeof entry.locations !== "object" || entry.locations === null) {
      return { ok: false, error: "locations must be an object." };
    }
    const locations: Record<string, string[]> = {};
    for (const [path, lines] of Object.entries(
      entry.locations as Record<string, unknown>,
    )) {
      if (!LOCATION_PATH_RE.test(path)) {
        return { ok: false, error: `Location path "${path}" is invalid.` };
      }
      if (!Array.isArray(lines)) {
        return { ok: false, error: `Location ${path} must be a list of directives.` };
      }
      const out: string[] = [];
      for (const line of lines) {
        const l = validateDirectiveLine(String(line));
        if (!l.ok) return { ok: false, error: `Location ${path}: ${l.error}` };
        out.push(l.value);
      }
      locations[path] = out;
    }
    config.locations = locations;
  }

  return { ok: true, value: config };
}

export function parseTemplateImport(
  raw: string,
): ValidationResult<TemplateImportParse> {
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
      error: 'Expected an object keyed by template name, e.g. { "ghost": { ... } }.',
    };
  }

  const valid: ParsedImportTemplate[] = [];
  const invalid: { name: string; reason: string }[] = [];

  for (const [name, body] of Object.entries(data as Record<string, unknown>)) {
    if (!TEMPLATE_NAME_RE.test(name)) {
      invalid.push({ name, reason: "Invalid template name." });
      continue;
    }
    const cfg = validateTemplateConfig(body);
    if (!cfg.ok) {
      invalid.push({ name, reason: cfg.error });
      continue;
    }
    valid.push({
      name,
      description: cfg.value.description ?? null,
      config: cfg.value,
    });
  }

  return { ok: true, value: { valid, invalid } };
}
