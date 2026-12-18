"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { logout } from "@/app/actions";
import { TZ_COOKIE } from "@/lib/dates";

/** Hidden on the sign-in page, where there is no one to sign out. */
export function SignOut() {
  const pathname = usePathname();
  if (pathname === "/login") return null;
  return (
    <form action={logout}>
      <button type="submit" className="topbar__link">
        sign out
      </button>
    </form>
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
