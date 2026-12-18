"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Crosshair,
  Users,
  Map as MapIcon,
  Trophy,
  PlusCircle,
  KeyRound,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: Trophy },
  { href: "/players", label: "Players", icon: Users },
  { href: "/veto", label: "Map Veto", icon: MapIcon },
  { href: "/matches", label: "Matches", icon: Crosshair },
  { href: "/matches/new", label: "Log Match", icon: PlusCircle },
  { href: "/admin/tokens", label: "Host Tokens", icon: KeyRound },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0d1118]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 ring-1 ring-amber-500/40">
            <Crosshair className="h-5 w-5 text-amber-400" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-white">
              GG HUB
            </span>
            <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
              CS2
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href) &&
                  !(item.href === "/matches" && pathname === "/matches/new");

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden md:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
