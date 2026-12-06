"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { BrandHeader } from "./BrandHeader";

const LINKS = [
  { label: "Guest Home", href: "/guest" },
  { label: "About Us", href: "/about" },
  { label: "Courses", href: "/courses" },
  { label: "Instructors", href: "/instructors" },
  { label: "Reviews", href: "/reviews" },
  { label: "Contact", href: "/contact" },
];

export function PublicNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-[#102B50]/[0.08] shadow-[0_4px_24px_-6px_rgba(16,43,80,0.06)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <BrandHeader href="/" />

        <nav className="hidden lg:flex items-center gap-1.5">
          {LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 py-2 rounded-xl text-sm whitespace-nowrap transition-all duration-200 no-underline ${
                  active
                    ? "bg-[#E6F0FD] text-[#102B50] font-semibold border border-[#1E5BB8]/15"
                    : "text-[#4E607A] font-medium hover:text-[#102B50] hover:bg-[#F0F5FC]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <Link
            href="/guest"
            className="px-4 py-2 veena-btn-secondary text-sm font-semibold whitespace-nowrap no-underline"
          >
            Guest Mode
          </Link>
          <Link
            href="/login"
            className="px-4 py-2 veena-btn-primary text-sm font-semibold whitespace-nowrap no-underline"
          >
            Login
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="lg:hidden h-10 w-10 flex items-center justify-center rounded-xl veena-btn-secondary text-[#102B50]"
          aria-label="Toggle navigation"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="lg:hidden border-t border-[#102B50]/[0.08] bg-white/95 backdrop-blur-xl px-4 py-4 space-y-2 shadow-lg">
          {LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className={`block px-3.5 py-2.5 rounded-xl text-sm transition no-underline ${
                pathname === item.href
                  ? "bg-[#E6F0FD] text-[#102B50] font-semibold"
                  : "text-[#102B50] font-medium hover:bg-[#F0F5FC]"
              }`}
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2 grid grid-cols-2 gap-2">
            <Link
              href="/guest"
              onClick={() => setOpen(false)}
              className="block text-center px-4 py-2.5 veena-btn-secondary text-sm font-semibold whitespace-nowrap no-underline"
            >
              Guest Mode
            </Link>
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="block text-center px-4 py-2.5 veena-btn-primary text-sm font-semibold whitespace-nowrap no-underline"
            >
              Login
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
