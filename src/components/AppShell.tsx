"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Crown,
  Download,
  Film,
  Home,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Play,
  PlusSquare,
  Search,
  Shield,
  ShieldAlert,
  Sun,
  User,
  Video,
  X,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { PLANS } from "@/lib/plans";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/?category=Premium+Courses", label: "Premium Courses", icon: Film },
  { href: "/meet", label: "utubeee Meet", icon: Video },
  { href: "/downloads", label: "Downloads", icon: Download },
  { href: "/subscriptions", label: "Subscriptions (INR)", icon: Crown },
  { href: "/security", label: "Account Security", icon: Shield },
  { href: "/moderation", label: "Moderation Queue", icon: ShieldAlert },
  { href: "/profile", label: "Profile & History", icon: User },
  { href: "/studio", label: "Demo Video Studio", icon: PlusSquare },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, subscription, theme, themeMode, ist, setThemePreference, refreshSession } =
    useApp();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const planId = subscription?.planId || "free";
  const planName = PLANS[planId].name;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
    setMobileSearchOpen(false);
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resumeDemo: false }),
    });
    setUserMenuOpen(false);
    await refreshSession();
    router.push("/login");
  };

  return (
    <div className="min-h-screen bg-white text-zinc-900 dark:bg-[#0f0f0f] dark:text-zinc-100 flex flex-col">
      {/* Top YouTube-style Header */}
      <header className="sticky top-0 z-40 h-14 px-3 sm:px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#0f0f0f]/95 backdrop-blur flex items-center justify-between gap-2">
        {/* Left: Menu + Brand */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="p-2 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          >
            <Menu className="w-5 h-5" />
          </button>

          <Link href="/" className="flex items-center gap-1.5 group">
            <span className="w-8 h-6 rounded-lg bg-[#ff0033] flex items-center justify-center shadow-sm group-hover:scale-105 transition">
              <Play className="w-4 h-4 text-white fill-white" />
            </span>
            <span className="font-extrabold text-lg tracking-tight">
              utubeee
            </span>
            <span className="hidden sm:inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
              IN
            </span>
          </Link>
        </div>

        {/* Center: Search Bar */}
        <form
          onSubmit={handleSearch}
          className="hidden md:flex flex-1 max-w-xl items-center"
        >
          <div className="flex w-full items-center rounded-full border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#121212] overflow-hidden focus-within:border-blue-500">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search videos, courses, creators..."
              className="w-full bg-transparent px-4 py-1.5 text-sm outline-none"
            />
            <button
              type="submit"
              aria-label="Search"
              className="px-4 py-2 bg-zinc-100 dark:bg-zinc-800 border-l border-zinc-300 dark:border-zinc-700 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Right: Actions + Plan + Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            aria-label="Open search"
            className="md:hidden p-2 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Search className="w-5 h-5" />
          </button>

          <Link
            href="/meet"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold transition"
          >
            <Video className="w-4 h-4 text-[#ff0033]" />
            <span>Meet</span>
          </Link>

          <Link
            href="/subscriptions"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold hover:bg-amber-500/20 transition"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{planName}</span>
          </Link>

          <button
            type="button"
            onClick={() =>
              setThemePreference(theme === "dark" ? "light" : "dark", "manual")
            }
            title={`Current: ${theme} (${themeMode === "auto_ist" ? "Auto IST" : "Manual"})`}
            className="p-2 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          >
            {theme === "dark" ? (
              <Sun className="w-5 h-5 text-amber-400" />
            ) : (
              <Moon className="w-5 h-5 text-zinc-700" />
            )}
          </button>

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="w-8 h-8 rounded-full object-cover border border-zinc-300 dark:border-zinc-700"
                />
                <span className="hidden lg:inline text-sm font-semibold">
                  {user.name}
                </span>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#1f1f23] shadow-2xl p-3 z-50">
                  <div className="flex items-center gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="w-10 h-10 rounded-full"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{user.name}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        @{user.username} · {planName} Plan
                      </p>
                    </div>
                  </div>

                  <div className="py-2 text-xs text-zinc-500 dark:text-zinc-400 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800">
                    <span>Theme ({themeMode === "auto_ist" ? "Auto IST" : "Manual"})</span>
                    <button
                      type="button"
                      onClick={() =>
                        setThemePreference(
                          ist?.recommendedTheme || "dark",
                          "auto_ist"
                        )
                      }
                      className="text-blue-500 hover:underline font-medium"
                    >
                      Use IST Auto
                    </button>
                  </div>

                  <div className="py-1.5 space-y-0.5 text-sm">
                    <Link
                      href="/profile"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <User className="w-4 h-4" /> Profile & Watch History
                    </Link>
                    <Link
                      href="/downloads"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Download className="w-4 h-4" /> My Downloads
                    </Link>
                    <Link
                      href="/subscriptions"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Crown className="w-4 h-4" /> Subscriptions & Billing
                    </Link>
                    <Link
                      href="/security"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Shield className="w-4 h-4" /> Account Security & OTP
                    </Link>
                    <Link
                      href="/login"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <LogIn className="w-4 h-4" /> Test Login / Switch User
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-red-500/10 text-red-500 text-left"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ff0033] text-white text-xs font-bold hover:bg-red-600 transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </header>

      {/* Mobile Search Bar */}
      {mobileSearchOpen && (
        <div className="md:hidden px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f0f0f]">
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search videos on utubeee..."
              className="flex-1 rounded-full border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-4 py-1.5 text-sm outline-none"
              autoFocus
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-full bg-[#ff0033] text-white text-xs font-semibold"
            >
              Go
            </button>
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              className="p-1.5 rounded-full"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Body with Sidebar + Main Content */}
      <div className="flex flex-1">
        {/* Desktop Persistent Compact/Expanded Sidebar */}
        <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-zinc-200 dark:border-zinc-800 p-3 gap-1 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href.split("?")[0]);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-zinc-100 dark:bg-zinc-800 font-semibold text-zinc-950 dark:text-white"
                    : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}

          {ist && (
            <div className="mt-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3 text-xs space-y-1">
              <div className="font-semibold flex items-center justify-between">
                <span>IST Theme Engine</span>
                <span className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-[10px]">
                  {theme.toUpperCase()}
                </span>
              </div>
              <p className="text-zinc-500 dark:text-zinc-400">{ist.formattedTime}</p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                5 AM–12 PM IST → Light · Other times → Dark
              </p>
            </div>
          )}
        </aside>

        {/* Slide-Over Mobile/Tablet Drawer */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/60"
              onClick={() => setSidebarOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0f0f0f] h-full p-4 flex flex-col gap-1 overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-zinc-200 dark:border-zinc-800">
                <span className="font-extrabold text-lg flex items-center gap-2">
                  <span className="w-7 h-5 rounded bg-[#ff0033] flex items-center justify-center">
                    <Play className="w-3.5 h-3.5 text-white fill-white" />
                  </span>
                  utubeee
                </span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="p-1.5 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 min-w-0 pb-20 lg:pb-8">{children}</main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#0f0f0f]/95 backdrop-blur grid grid-cols-5 text-[10px] font-medium">
        <Link
          href="/"
          className={`flex flex-col items-center justify-center gap-0.5 ${
            pathname === "/" ? "text-[#ff0033]" : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </Link>
        <Link
          href="/meet"
          className={`flex flex-col items-center justify-center gap-0.5 ${
            pathname.startsWith("/meet")
              ? "text-[#ff0033]"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <Video className="w-4 h-4" />
          <span>Meet</span>
        </Link>
        <Link
          href="/downloads"
          className={`flex flex-col items-center justify-center gap-0.5 ${
            pathname.startsWith("/downloads")
              ? "text-[#ff0033]"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <Download className="w-4 h-4" />
          <span>Downloads</span>
        </Link>
        <Link
          href="/subscriptions"
          className={`flex flex-col items-center justify-center gap-0.5 ${
            pathname.startsWith("/subscriptions")
              ? "text-[#ff0033]"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <Crown className="w-4 h-4" />
          <span>Plans</span>
        </Link>
        <Link
          href="/profile"
          className={`flex flex-col items-center justify-center gap-0.5 ${
            pathname.startsWith("/profile") || pathname.startsWith("/security")
              ? "text-[#ff0033]"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          <User className="w-4 h-4" />
          <span>{user?.name || "Profile"}</span>
        </Link>
      </nav>
    </div>
  );
}
