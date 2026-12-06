"use client";

import { useState } from "react";
import Link from "next/link";
import { LogOut, MoreHorizontal } from "lucide-react";
import type { NavItem } from "@/components/layout/PortalShell";
import { MobileBottomSheet } from "./MobilePrimitives";

function isNavActive(pathname: string, itemHref: string, rootHref: string): boolean {
  if (itemHref === rootHref) return pathname === itemHref;
  return pathname === itemHref || pathname.startsWith(`${itemHref}/`);
}

export function MobilePortalBottomNav({
  navItems,
  pathname,
  roleLabel,
  userName,
  onLogout,
}: {
  navItems: NavItem[];
  pathname: string;
  roleLabel: string;
  userName: string;
  onLogout: () => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const rootHref = navItems[0]?.href ?? "/";
  const hasOverflow = navItems.length > 5;
  const primaryItems = hasOverflow ? navItems.slice(0, 4) : navItems.slice(0, 5);
  const overflowItems = hasOverflow ? navItems.slice(4) : [];
  const overflowActive = overflowItems.some((item) =>
    isNavActive(pathname, item.href, rootHref)
  );

  return (
    <>
      <nav
        className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-white/90 backdrop-blur-xl border-t border-white/80 shadow-[0_-4px_20px_rgba(16,43,80,0.06)] flex items-center justify-around h-16 px-1"
        aria-label="Mobile bottom navigation"
        data-testid="mobile-bottom-nav"
      >
        {primaryItems.map((item) => {
          const active = isNavActive(pathname, item.href, rootHref);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[10px] font-semibold transition min-w-[56px] ${
                active ? "text-[#1E5BB8] bg-[#E6F0FD]/75" : "text-[#4E607A]"
              }`}
            >
              {item.icon}
              <span className="truncate max-w-[62px]">{item.label}</span>
            </Link>
          );
        })}

        {hasOverflow && (
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More portal pages"
            className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[10px] font-semibold transition min-w-[56px] ${
              overflowActive || moreOpen
                ? "text-[#1E5BB8] bg-[#E6F0FD]/75"
                : "text-[#4E607A]"
            }`}
          >
            <MoreHorizontal className="h-4 w-4" />
            <span>More</span>
          </button>
        )}
      </nav>

      <MobileBottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={`${roleLabel} Navigation`}
        subtitle={userName}
      >
        <div className="grid grid-cols-2 gap-2.5">
          {navItems.map((item) => {
            const active = isNavActive(pathname, item.href, rootHref);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className={`flex items-center gap-2.5 px-3.5 py-3 rounded-2xl text-xs font-semibold border transition ${
                  active
                    ? "bg-[#E6F0FD] border-[#1E5BB8]/25 text-[#102B50]"
                    : "bg-white/80 border-white text-[#4E607A]"
                }`}
              >
                <span className={active ? "text-[#1E5BB8]" : "text-[#4E607A]"}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setMoreOpen(false);
            onLogout();
          }}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border border-red-200/80 bg-red-50/80 text-xs font-semibold text-[#C84B47]"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </MobileBottomSheet>
    </>
  );
}
