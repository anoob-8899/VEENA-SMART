"use client";

import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, LogOut, Menu, X } from "lucide-react";
import { BrandHeader } from "./BrandHeader";
import { useIsMobileViewport } from "@/lib/viewport";

const MobilePortalBottomNav = dynamic(
  () => import("@/components/mobile/MobilePortalNavigation").then((m) => m.MobilePortalBottomNav),
  { ssr: false }
);

export interface NavItem {
  label: string;
  href: string;
  icon: ReactNode;
}

interface PortalShellProps {
  roleLabel: "Admin" | "Instructor" | "Student";
  userName: string;
  navItems: NavItem[];
  children: ReactNode;
  notificationsHref?: string | null;
  mustChangePassword?: boolean;
  changePasswordHref?: string;
}

export function PortalShell({
  roleLabel,
  userName,
  navItems,
  children,
  notificationsHref,
  mustChangePassword = false,
  changePasswordHref,
}: PortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isMobile = useIsMobileViewport();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex text-[#102B50] md:p-3 lg:p-4 md:gap-4">
      {/* Desktop & Tablet Floating Frosted Sidebar */}
      <aside className="hidden md:flex md:w-20 lg:w-64 flex-col shrink-0 veena-panel sticky top-4 h-[calc(100vh-2rem)] overflow-hidden">
        <div className="h-16 px-4 flex items-center justify-center lg:justify-start border-b border-[#102B50]/[0.06]">
          <div className="hidden lg:block">
            <BrandHeader href={navItems[0]?.href ?? "/"} />
          </div>
          <div className="lg:hidden">
            <BrandHeader href={navItems[0]?.href ?? "/"} compact />
          </div>
        </div>

        <nav className="flex-1 py-4 px-2.5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== navItems[0]?.href && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                title={item.label}
                className={`flex items-center justify-center lg:justify-start gap-3 px-3 py-2.5 rounded-2xl text-sm transition-all duration-200 ${
                  active
                    ? "bg-[#E6F0FD] text-[#102B50] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]"
                    : "text-[#4E607A] font-medium hover:bg-white/70 hover:text-[#102B50]"
                }`}
              >
                <span className={`shrink-0 ${active ? "text-[#1E5BB8]" : "text-[#4E607A]"}`}>
                  {item.icon}
                </span>
                <span className="hidden lg:inline truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#102B50]/[0.06]">
          <div className="hidden lg:flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-[#F0F5FC]/80 border border-white/80 shadow-[inset_0_1px_2px_rgba(16,43,80,0.03)]">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#102B50] truncate">{userName}</p>
              <p className="text-[11px] text-[#4E607A]">{roleLabel} Portal</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="p-2 rounded-xl text-[#4E607A] hover:text-[#102B50] hover:bg-white/90 transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="lg:hidden w-full flex items-center justify-center p-2.5 rounded-xl text-[#4E607A] hover:text-[#102B50] hover:bg-white/70 transition"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-[#102B50]/25 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#F0F5FC]/95 backdrop-blur-2xl border-r border-white/80 text-[#102B50] flex flex-col h-full z-10 shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#102B50]/[0.06]">
              <BrandHeader href={navItems[0]?.href ?? "/"} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-xl text-[#4E607A] hover:bg-white/80 hover:text-[#102B50] transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm transition ${
                      active
                        ? "bg-[#E6F0FD] text-[#102B50] font-semibold"
                        : "text-[#4E607A] font-medium hover:bg-white/70 hover:text-[#102B50]"
                    }`}
                  >
                    <span className={active ? "text-[#1E5BB8]" : "text-[#4E607A]"}>{item.icon}</span>
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#102B50]/[0.06] flex items-center justify-between bg-white/50">
              <div>
                <p className="text-sm font-semibold text-[#102B50]">{userName}</p>
                <p className="text-xs text-[#4E607A]">{roleLabel}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3.5 py-1.5 rounded-xl veena-btn-secondary text-xs font-semibold"
              >
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        <header className="h-16 veena-panel rounded-none md:rounded-2xl px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 md:top-4 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-2 rounded-xl veena-btn-secondary text-[#102B50]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="md:hidden">
              <BrandHeader href={navItems[0]?.href ?? "/"} />
            </div>
            <div className="hidden md:flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold border border-[#1E5BB8]/15">
                <span className="h-1.5 w-1.5 rounded-full bg-[#1E5BB8]" />
                {roleLabel} Workspace
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {notificationsHref && (
              <Link
                href={notificationsHref}
                prefetch={false}
                className="h-10 w-10 rounded-2xl veena-btn-secondary flex items-center justify-center text-[#102B50] hover:text-[#1E5BB8]"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
              </Link>
            )}
            <div
              className={`hidden sm:flex items-center gap-2.5 ${
                notificationsHref ? "pl-3 border-l border-[#102B50]/[0.08]" : ""
              }`}
            >
              <div className="h-9 w-9 rounded-full bg-[#E6F0FD] text-[#102B50] border border-white/80 shadow-xs flex items-center justify-center text-xs font-bold">
                {userName.slice(0, 2).toUpperCase()}
              </div>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-[#102B50]">{userName}</p>
                <p className="text-[11px] text-[#4E607A]">{roleLabel}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0 px-4 pt-5 pb-6 md:px-1 md:pt-5 lg:px-2 max-w-[1440px] w-full mx-auto">
          {mustChangePassword && changePasswordHref && (
            <div className="mb-5 rounded-2xl border border-amber-200/90 bg-amber-50/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <p className="font-medium text-[#102B50]">
                You are signed in with a temporary password issued by the office. Please set a private permanent password.
              </p>
              <Link
                href={changePasswordHref}
                className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-xl bg-[#102B50] text-white font-semibold hover:bg-[#1E5BB8] transition shrink-0"
              >
                Update Password
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      {isMobile === true && (
        <MobilePortalBottomNav
          navItems={navItems}
          pathname={pathname}
          roleLabel={roleLabel}
          userName={userName}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}
