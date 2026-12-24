"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/dashboard/upstreams", label: "Upstreams" },
  { href: "/dashboard/websites", label: "Websites" },
  { href: "/dashboard/templates", label: "Templates" },
  { href: "/dashboard/settings", label: "Settings" },
  { href: "/dashboard/caddy", label: "caddy.conf" },
  { href: "/dashboard/config", label: "nginx.conf" },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-row gap-1 sm:flex-col">
      {items.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={
              "rounded-md px-3 py-2 text-sm font-medium transition-colors " +
              (active
                ? "bg-ink-3 text-amber"
                : "text-mist hover:bg-ink-2 hover:text-paper")
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
