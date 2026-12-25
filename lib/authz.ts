// Operator-designated admin users, by email, via the ADMIN_EMAILS env var
// (comma-separated). Admins bypass the SSRF/private-range guard so they can
// point at any address — including the private IPs a self-hoster legitimately
// uses. Everyone else is subject to the blocklist. Env-only; not tenant-editable.
export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase());
}
