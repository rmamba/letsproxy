"use client";

// Re-opens the consent banner (handled by components/analytics.tsx) so a
// visitor can change a prior choice. Dispatches a window event the Analytics
// component listens for.
export function CookieSettingsLink() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("lp-open-consent"))}
      className="text-sm text-mist transition-colors hover:text-paper"
    >
      Cookie settings
    </button>
  );
}
