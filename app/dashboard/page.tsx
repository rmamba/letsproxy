import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Belt-and-suspenders — middleware already guards this route.
  if (!user) redirect("/login");

  const name =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    null;

  return (
    <main className="relative z-10 mx-auto max-w-page px-6 py-20">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber">
        signed in
      </p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-paper">
        {name ?? user.email}
      </h1>
      {name && <p className="text-sm text-mist">{user.email}</p>}

      <div className="mt-10 max-w-md rounded-xl border border-line bg-ink-2/70 p-6">
        <h2 className="font-display text-sm font-semibold text-paper">Account</h2>
        <p className="mt-3 text-sm text-mist">
          This is a protected page. Unauthenticated visitors are redirected to
          login by the middleware. Your session lives in an httpOnly cookie —
          it isn&apos;t readable from client-side JavaScript.
        </p>
        <form action="/auth/signout" method="post" className="mt-5">
          <button
            type="submit"
            className="inline-flex items-center rounded-md border border-line px-4 py-2 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
          >
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
