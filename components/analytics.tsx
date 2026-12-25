"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

type Consent = "granted" | "denied";
const STORAGE_KEY = "lp-ga-consent";

// GA4, consent-gated. Nothing loads until the visitor accepts; declining (or
// not choosing) loads no gtag and sets no GA cookies. Shown only when GA is
// configured. Dashboard routes are tracked only when trackDashboard is true.
export function Analytics({
  gaId,
  trackDashboard,
}: {
  gaId: string;
  trackDashboard: boolean;
}) {
  const pathname = usePathname();
  const [consent, setConsent] = useState<Consent | null>(null);
  const [ready, setReady] = useState(false);
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v === "granted" || v === "denied") setConsent(v);
    } catch {
      /* storage unavailable — treat as undecided */
    }
    setReady(true);

    // The footer "Cookie settings" link re-opens the banner via this event.
    const open = () => setReopened(true);
    window.addEventListener("lp-open-consent", open);
    return () => window.removeEventListener("lp-open-consent", open);
  }, []);

  function clearGaCookies() {
    try {
      for (const c of document.cookie.split(";")) {
        const name = c.split("=")[0].trim();
        if (name === "_ga" || name === "_gid" || name.startsWith("_ga_")) {
          document.cookie = `${name}=; Max-Age=0; path=/`;
          document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname}`;
        }
      }
    } catch {
      /* ignore */
    }
  }

  function choose(v: Consent) {
    const changed = consent !== null && consent !== v;
    try {
      localStorage.setItem(STORAGE_KEY, v);
    } catch {
      /* ignore */
    }
    setConsent(v);
    setReopened(false);
    if (v === "denied") clearGaCookies();
    // Changing a prior choice via settings: reload so the new state applies
    // cleanly (load gtag, or fully drop it after clearing cookies).
    if (changed) location.reload();
  }

  // Don't track the dashboard unless opted in.
  const onDashboard = pathname?.startsWith("/dashboard") ?? false;
  if (onDashboard && !trackDashboard) return null;

  const showBanner = ready && (consent === null || reopened);
  const loadGa = consent === "granted";

  return (
    <>
      {loadGa && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
            strategy="afterInteractive"
          />
          <Script id="ga-init" strategy="afterInteractive">
            {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${gaId}');`}
          </Script>
        </>
      )}

      {showBanner && (
        <div
          role="dialog"
          aria-label="Cookie consent"
          className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-ink-2/95 backdrop-blur-sm"
        >
          <div className="mx-auto flex max-w-page flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-mist">
              We use Google Analytics to understand traffic. It only runs if you
              accept — no analytics cookies are set otherwise.
            </p>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => choose("denied")}
                className="rounded-md border border-line px-4 py-2 text-sm font-medium text-paper transition-colors hover:border-mist"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => choose("granted")}
                className="rounded-md bg-amber px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5"
              >
                Accept
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
