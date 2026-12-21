"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Standings" },
  { href: "/stats", label: "Player Stats" },
  { href: "/players", label: "Roster" },
  { href: "/veto", label: "Map Veto" },
  { href: "/matches", label: "Matches" },
  { href: "/matches/new", label: "Log Match" },
  { href: "/host", label: "Host Guide" },
  { href: "/admin/tokens", label: "Host Tokens" },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-base-300 bg-base-100">
      <div className="mx-auto flex h-13 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 text-sm font-bold tracking-[0.14em] text-base-content"
        >
          <span>NEWBAS</span>
          <span className="rounded-sm border border-base-300 bg-base-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-normal text-base-content/70">
            CS2
          </span>
        </Link>

        <nav className="flex items-center gap-0.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : item.href === "/stats"
                  ? pathname === "/stats" || /^\/players\/[^/]+$/.test(pathname)
                  : item.href === "/players"
                    ? pathname === "/players"
                    : pathname.startsWith(item.href) &&
                      !(item.href === "/matches" && pathname === "/matches/new");

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-base-300 text-base-content"
                    : "text-base-content/65 hover:bg-base-200 hover:text-base-content"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
