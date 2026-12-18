"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { logout } from "@/app/actions";
import { TZ_COOKIE } from "@/lib/dates";

const LINKS = [
  { href: "/", label: "week" },
  { href: "/calendar", label: "calendar" },
  { href: "/goals", label: "goals" },
];

export function Nav({ canSignOut }: { canSignOut: boolean }) {
  const pathname = usePathname();
  if (pathname === "/login") return null;
  return <NavLinks pathname={pathname} canSignOut={canSignOut} />;
}

/** `pathname` is null in the prerendered shell, before the URL is known. */
export function NavLinks({ pathname, canSignOut }: { pathname: string | null; canSignOut: boolean }) {
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map(({ href, label }) => {
        const current = href === "/" ? pathname === "/" : Boolean(pathname?.startsWith(href));
        return (
          <Link key={href} href={href} aria-current={current ? "page" : undefined}>
            {label}
          </Link>
        );
      })}
      {canSignOut && (
        <form action={logout}>
          <button type="submit">sign out</button>
        </form>
      )}
    </nav>
  );
}

/** Tells the server this browser's time zone, so "today" is your today on every device. */
export function TimeZoneSync() {
  const router = useRouter();
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const current = document.cookie.match(new RegExp(`(?:^|; )${TZ_COOKIE}=([^;]*)`))?.[1];
    if (current && decodeURIComponent(current) === zone) return;
    document.cookie = `${TZ_COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [router]);
  return null;
}
