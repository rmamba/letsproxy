import { redirect } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { SidebarNav } from "@/components/sidebar-nav";
import { createClient } from "@/lib/supabase/server";

// Auth guard for the whole dashboard (middleware guards it too). The sidebar
// and chrome live here so every sub-route shares them.
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const name =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    user.email;

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-page flex-col px-6">
      <header className="flex h-16 items-center justify-between border-b border-line">
        <Link href="/dashboard/upstreams" aria-label="Let's Proxy">
          <Logo />
        </Link>
        <div className="flex items-center gap-4">
          <span className="hidden text-sm text-mist sm:inline">{name}</span>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex items-center rounded-md border border-line px-3 py-1.5 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-8 py-8 sm:flex-row">
        <aside className="sm:w-48 sm:shrink-0">
          <SidebarNav />
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
