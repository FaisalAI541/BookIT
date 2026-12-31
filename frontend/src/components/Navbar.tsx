"use client";

import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { AlertBell } from "./PriceAlerts";
import { useAuth } from "./AuthProvider";

const emptySubscribe = () => () => {};

export function Navbar() {
  const pathname = usePathname();
  const category = useSearchParams().get("category");
  const movies = pathname.startsWith("/movies/") || (pathname === "/" && category === "MOVIE");
  const {theme, setTheme} = useTheme();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const showLoading = !hydrated || loading;
  const activeUser = hydrated ? user : null;

  function handleLogout() {
    logout();
    router.push("/");
  }

  const navLinkClass = (href: string) => {
    const active = href === "/?category=MOVIE" ? movies : href === "/" ? pathname === "/" && !movies : pathname.startsWith(href);
    return `rounded-lg px-1.5 py-1.5 text-sm sm:px-3 font-medium transition-colors ${
      active
        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
    }`;
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-1 px-2 min-[360px]:px-4 sm:gap-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            <span className="hidden min-[430px]:flex h-8 w-8 items-center justify-center rounded-lg bg-rose-700 text-sm font-black text-white shadow-sm">
              B
            </span>
            <span className="text-2xl font-black tracking-tighter">BookIt</span>
          </Link>
          <nav className="hidden items-center gap-1 lg:flex">
            <Link href="/" className={navLinkClass("/")}>
              Events
            </Link>
            <Link href="/?category=MOVIE" className={navLinkClass("/?category=MOVIE")}>Movies</Link>
            <Link href="/community" className={navLinkClass("/community")}>Community</Link>
            {activeUser && (
              <Link href="/bookings" className={navLinkClass("/bookings")}>
                My Bookings
              </Link>
            )}
            {activeUser?.role === "STAFF" && (
              <Link href="/entry" className={navLinkClass("/entry")}>Check-in</Link>
            )}
            {activeUser?.role === "ADMIN" && (
              <Link href="/admin" className={navLinkClass("/admin")}>
                Admin
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-1 whitespace-nowrap sm:gap-3">
          {activeUser && <AlertBell />}
          <select aria-label="Color theme" className="theme-select" value={hydrated ? theme ?? "system" : "system"} onChange={event => setTheme(event.target.value)}>
            <option value="system">◐ Auto</option><option value="light">☀ Light</option><option value="dark">☾ Dark</option>
          </select>
          {showLoading ? (
            <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          ) : activeUser ? (
            <>
              <div className="hidden items-center gap-2 xl:flex">
                <span className="max-w-40 truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                  {activeUser.name}
                </span>
                {activeUser.role === "ADMIN" && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                    Admin
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-1.5 py-1.5 text-sm sm:px-3 font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-rose-700 px-2 py-1.5 sm:px-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-rose-600"
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Compact mobile navigation */}
      <nav className="flex items-center gap-1 overflow-x-auto whitespace-nowrap border-t border-slate-200/70 px-4 py-2 lg:hidden dark:border-slate-800">
        <Link href="/" className={navLinkClass("/")}>
          Events
        </Link>
        <Link href="/?category=MOVIE" className={navLinkClass("/?category=MOVIE")}>Movies</Link>
        <Link href="/community" className={navLinkClass("/community")}>Community</Link>
        {activeUser && (
          <Link href="/bookings" className={navLinkClass("/bookings")}>
            My Bookings
          </Link>
        )}
        {activeUser?.role === "STAFF" && (
          <Link href="/entry" className={navLinkClass("/entry")}>Check-in</Link>
        )}
        {activeUser?.role === "ADMIN" && (
          <Link href="/admin" className={navLinkClass("/admin")}>
            Admin
          </Link>
        )}
      </nav>
    </header>
  );
}
