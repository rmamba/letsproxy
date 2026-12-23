import Link from "next/link";
import { Logo } from "@/components/logo";
import { siteConfig } from "@/lib/site-config";
import { createClient } from "@/lib/supabase/server";

export async function SiteHeader() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <header className="relative z-10">
      <div className="mx-auto flex h-16 max-w-page items-center justify-between px-6">
        <Link href="/" aria-label={siteConfig.name}>
          <Logo />
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          {siteConfig.nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="hidden rounded-md px-3 py-2 text-sm text-mist transition-colors hover:text-paper sm:inline-block"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href={user ? "/dashboard" : "/login"}
            className="ml-1 inline-flex items-center rounded-md border border-line bg-ink-2 px-4 py-2 text-sm font-medium text-paper transition-colors hover:border-amber hover:text-amber"
          >
            {user ? "Dashboard" : "Log in"}
          </Link>
        </nav>
      </div>
      <div className="mx-auto max-w-page px-6">
        <div className="h-px w-full bg-line" />
      </div>
    </header>
  );
}
