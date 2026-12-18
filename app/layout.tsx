import type { Metadata } from "next";
import { Onest, Outfit } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Nav, NavLinks, TimeZoneSync } from "@/components/shell";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], weight: ["300", "500"], variable: "--font-outfit" });
const onest = Onest({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-onest" });

export const metadata: Metadata = {
  title: "tracker",
  description: "Hours and goals, planned by the day.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const canSignOut = Boolean(process.env.APP_PASSWORD);
  return (
    <html lang="en" className={`${outfit.variable} ${onest.variable}`}>
      <body>
        <header className="topbar">
          <div className="container topbar__inner">
            <Link className="wordmark" href="/">
              tracker
            </Link>
            <Suspense fallback={<NavLinks pathname={null} canSignOut={canSignOut} />}>
              <Nav canSignOut={canSignOut} />
            </Suspense>
          </div>
        </header>
        <main className="container main">{children}</main>
        <TimeZoneSync />
      </body>
    </html>
  );
}
