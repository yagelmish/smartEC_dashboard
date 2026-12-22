"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  LayoutDashboard,
  LogOut,
  Moon,
  Server,
  Settings,
  Sun,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/providers";
import type { UserProfile } from "@/lib/types";
import { useSignOut } from "@/lib/auth/use-sign-out";

interface AppShellProps {
  mode: "demo" | "live";
  profile: UserProfile;
  activeAlarmsCount: number;
  children: React.ReactNode;
}

export function AppShell({ mode, profile, activeAlarmsCount, children }: AppShellProps) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { signOut: handleSignOut, isSigningOut } = useSignOut(mode);

  const navItems = [
    { href: "/", label: "לוח בקרה", icon: LayoutDashboard },
    {
      href: "/alarms",
      label: "התראות",
      icon: Bell,
      badge: activeAlarmsCount > 0 ? activeAlarmsCount : undefined,
    },
    ...(profile.role === "admin"
      ? [{ href: "/admin", label: "ניהול ו-API", icon: Server }]
      : []),
    { href: "/settings", label: "הגדרות", icon: Settings },
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" || pathname.startsWith("/devices/") : pathname.startsWith(href);

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar (right side in RTL) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 border-l border-[var(--border)] bg-[var(--surface)] z-30">
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-[var(--border)]">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shadow-sm">
              <Zap className="h-5 w-5 fill-white" />
            </div>
            <div>
              <div className="font-extrabold text-base leading-none tracking-tight">
                SmartEC
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                ניטור מוני חשמל
              </div>
            </div>
          </Link>
        </div>

        {/* Mode indicator */}
        {mode === "demo" && (
          <div className="mx-3 mt-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
            <div className="font-bold">מצב הדגמה פעיל</div>
            <div className="opacity-90 mt-0.5">
              הנתונים מדומים. לחיבור חי הזן מפתחות ב-`.env.local`.
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4.5 w-4.5" />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom user + controls */}
        <div className="p-3 border-t border-[var(--border)] space-y-2">
          <div className="flex items-center justify-between px-2">
            <span className="text-xs text-[var(--text-muted)]">ערכת נושא</span>
            <button
              onClick={toggleTheme}
              aria-label="החלף ערכת נושא"
              className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl bg-[var(--surface-muted)] p-2.5">
            <div className="h-8 w-8 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {(profile.fullName || profile.email).charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate">{profile.fullName}</div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {profile.role === "admin" ? "מנהל מערכת" : profile.email}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              aria-label="התנתקות"
              title="התנתקות"
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pr-64 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="lg:hidden sticky top-0 z-20 h-14 px-4 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md">
          <Link href="/" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center">
              <Zap className="h-4 w-4 fill-white" />
            </div>
            <span className="font-extrabold text-base">SmartEC</span>
            {mode === "demo" && (
              <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold px-2 py-0.5">
                הדגמה
              </span>
            )}
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="החלף ערכת נושא"
              className="h-9 w-9 rounded-lg flex items-center justify-center hover:bg-[var(--surface-muted)] text-[var(--text-muted)] cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              aria-label="התנתקות"
              title="התנתקות"
              className="h-9 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              <span>{isSigningOut ? "מתנתק..." : "התנתקות"}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md flex items-center justify-around px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 min-w-16 py-1 rounded-xl text-[11px] font-medium transition-colors",
                active ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--text-muted)]"
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="absolute top-0.5 left-3 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
