// Single source of truth for landing-page copy.
// Edit here — the components read everything from this object.

export const siteConfig = {
  name: "Let's Proxy",
  // shown as "lets-proxy" in mono / route contexts
  handle: "lets-proxy",

  // Open-source project — everything is free; support is optional via GitHub.
  github: {
    repo: "rmamba/letsproxy",
    url: "https://github.com/rmamba/letsproxy",
    sponsorUrl: "https://github.com/sponsors/rmamba",
  },

  hero: {
    eyebrow: "reverse proxy · automatic TLS · zero yak-shaving",
    headline: "Route any request. Skip the config.",
    subhead:
      "Let's Proxy is a self-configuring reverse proxy for developers. Point a hostname at your service and it handles routing, certificates, and health checks for you — no nginx files, no renewal cron jobs, no 2 a.m. pages.",
    primaryCta: { label: "Log in", href: "/login" },
    secondaryCta: { label: "Read the docs", href: "/docs" },
  },

  // The animated request route in the hero
  route: {
    from: "curl api.acme.dev",
    node: "lets-proxy",
    to: "10.0.0.4:8080",
  },

  features: [
    {
      title: "Automatic TLS",
      body: "Certificates are issued and renewed for you. Every route is HTTPS, always current, nothing to remember.",
    },
    {
      title: "Route from the dashboard",
      body: "Add a hostname and point it at an upstream in the dashboard. Let's Proxy generates the config and pushes it to your server in seconds, not deploys.",
    },
    {
      title: "Health-aware",
      body: "Dead upstreams drop out of rotation on their own and traffic reroutes before anyone notices.",
    },
  ],

  // A concrete "show, don't tell" snippet: the real config Let's Proxy
  // generates from what you define in the dashboard.
  snippet: {
    caption:
      "Define a site in the dashboard — Let's Proxy generates the config and pushes it to Caddy, with TLS handled automatically.",
    lines: [
      { text: "api.acme.dev {", tone: "host" },
      { text: "    reverse_proxy 10.0.0.4:8080", tone: "cmd" },
      { text: "}", tone: "dim" },
    ],
  },

  nav: [
    { label: "Docs", href: "/docs" },
    { label: "Pricing", href: "/pricing" },
  ],

  footer: {
    tagline: "A reverse proxy that configures itself.",
    columns: [
      {
        heading: "Product",
        links: [
          { label: "Docs", href: "/docs" },
          { label: "Pricing", href: "/pricing" },
          { label: "GitHub", href: "https://github.com/rmamba/letsproxy", external: true },
        ],
      },
      {
        heading: "Company",
        links: [
          { label: "About", href: "/about" },
          { label: "Contact", href: "/contact" },
        ],
      },
    ],
  },
} as const;

export type SiteConfig = typeof siteConfig;
