import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { CaddySettingsForm } from "@/components/caddy-settings-form";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let adminUrl = "";
  let adminConfig = "";
  let hasToken = false;
  let webhookUrl = "";
  let hasWebhookSecret = false;
  let apiKeyPrefix: string | null = null;
  let apiKeyCreatedAt: string | null = null;
  let serviceConfigured = true;

  // The app's own base URL, for the example curl in the API section.
  const site = siteUrl();

  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("caddy_settings")
      .select(
        "admin_url, admin_config, auth_header, webhook_url, webhook_secret, api_key_prefix, api_key_created_at",
      )
      .eq("user_id", user!.id)
      .maybeSingle();
    adminUrl = (data?.admin_url as string) ?? "";
    adminConfig = (data?.admin_config as string) ?? "";
    hasToken = Boolean(data?.auth_header);
    webhookUrl = (data?.webhook_url as string) ?? "";
    hasWebhookSecret = Boolean(data?.webhook_secret);
    apiKeyPrefix = (data?.api_key_prefix as string) ?? null;
    apiKeyCreatedAt = (data?.api_key_created_at as string) ?? null;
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

      <CaddySettingsForm
        adminUrl={adminUrl}
        adminConfig={adminConfig}
        hasToken={hasToken}
        webhookUrl={webhookUrl}
        hasWebhookSecret={hasWebhookSecret}
        apiKeyPrefix={apiKeyPrefix}
        apiKeyCreatedAt={apiKeyCreatedAt}
        siteUrl={site}
      />
    </div>
  );
}
