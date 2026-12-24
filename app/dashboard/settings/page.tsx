import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CaddySettingsForm } from "@/components/caddy-settings-form";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let adminUrl = "";
  let hasToken = false;
  let serviceConfigured = true;

  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("caddy_settings")
      .select("admin_url, auth_header")
      .eq("user_id", user!.id)
      .maybeSingle();
    adminUrl = (data?.admin_url as string) ?? "";
    hasToken = Boolean(data?.auth_header);
  } catch {
    serviceConfigured = false;
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-paper">Settings</h1>
        <p className="mt-1 text-sm text-mist">
          Connect to your Caddy server and push the generated config.
        </p>
      </div>

      {!serviceConfigured && (
        <p className="mb-6 max-w-xl rounded-md border border-amber/40 bg-amber/10 px-4 py-3 text-sm text-amber-soft">
          Settings storage is disabled: set{" "}
          <span className="font-mono">SUPABASE_SERVICE_ROLE_KEY</span> in the
          environment so the Caddy credential can be stored server-side. See
          SETUP.md.
        </p>
      )}

      <CaddySettingsForm adminUrl={adminUrl} hasToken={hasToken} />
    </div>
  );
}
