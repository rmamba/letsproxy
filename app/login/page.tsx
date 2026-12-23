import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { createClient } from "@/lib/supabase/server";
import { signInWithGoogle } from "./actions";

const errorMessages: Record<string, string> = {
  oauth: "Sign-in didn't complete. Please try again.",
  missing_code: "Sign-in didn't complete. Please try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string; next?: string };
}) {
  // Already signed in? Skip the login screen.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/dashboard");

  const error = searchParams.error
    ? (errorMessages[searchParams.error] ??
      "Sign-in didn't complete. Please try again.")
    : null;
  const next = searchParams.next ?? "/dashboard";

  return (
    <main className="relative z-10 flex min-h-screen flex-col items-center justify-center px-6">
      <Link href="/" aria-label="Back to home">
        <Logo />
      </Link>

      <div className="mt-8 w-full max-w-sm rounded-xl border border-line bg-ink-2/70 p-8 backdrop-blur-sm">
        <h1 className="font-display text-2xl font-semibold text-paper">Log in</h1>
        <p className="mt-2 text-sm text-mist">
          Continue with your Google account.
        </p>

        {error && (
          <p className="mt-4 rounded-md border border-amber/40 bg-amber/10 px-3 py-2 text-sm text-amber-soft">
            {error}
          </p>
        )}

        {/* Server action — the OAuth flow starts server-side, no client JS. */}
        <form action={signInWithGoogle} className="mt-6">
          <input type="hidden" name="next" value={next} />
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-3 rounded-md border border-line bg-paper px-5 py-3 text-sm font-medium text-ink transition-opacity hover:opacity-90"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.71-1.57 2.68-3.89 2.68-6.62z" />
              <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.85.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
              <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
              <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
            </svg>
            Continue with Google
          </button>
        </form>
      </div>

      <Link
        href="/"
        className="mt-6 text-sm text-mist transition-colors hover:text-paper"
      >
        ← Back to home
      </Link>
    </main>
  );
}
