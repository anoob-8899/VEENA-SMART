"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Calendar, History, Home, User } from "lucide-react";
import { useIsMobileViewport } from "@/lib/viewport";
import { useGuestApp } from "./GuestAppContext";
import type { GuestProfileView, GuestTab } from "@/lib/guest-types";

const PROFILE_VIEW_TITLES: Record<GuestProfileView, string> = {
  menu: "Profile",
  about: "About Us",
  courses: "Courses",
  instructors: "Instructors",
  reviews: "Student Reviews",
  contact: "Contact Us",
  details: "My Details",
  help: "Help & Support",
  assistance: "Booking Assistance",
  privacy: "Privacy Policy",
  terms: "Terms & Conditions",
};

const NAV_ITEMS: Array<{
  key: GuestTab;
  desktopLabel: string;
  mobileLabel: string;
  accessibleLabel: string;
  icon: (active: boolean) => ReactNode;
}> = [
  {
    key: "home",
    desktopLabel: "Home",
    mobileLabel: "Home",
    accessibleLabel: "Home",
    icon: (active) => <Home className={`h-5 w-5 ${active ? "stroke-[2.25]" : "stroke-[1.9]"}`} />,
  },
  {
    key: "book",
    desktopLabel: "Bookings",
    mobileLabel: "Bookings",
    accessibleLabel: "Bookings",
    icon: (active) => (
      <Calendar className={`h-5 w-5 ${active ? "stroke-[2.25]" : "stroke-[1.9]"}`} />
    ),
  },
  {
    key: "history",
    desktopLabel: "Previous Bookings",
    mobileLabel: "Previous",
    accessibleLabel: "Previous Bookings",
    icon: (active) => (
      <History className={`h-5 w-5 ${active ? "stroke-[2.25]" : "stroke-[1.9]"}`} />
    ),
  },
  {
    key: "profile",
    desktopLabel: "Profile",
    mobileLabel: "Profile",
    accessibleLabel: "Profile",
    icon: (active) => <User className={`h-5 w-5 ${active ? "stroke-[2.25]" : "stroke-[1.9]"}`} />,
  },
];

export function GuestShell({ children }: { children: ReactNode }) {
  const isMobile = useIsMobileViewport();
  const {
    tab,
    profileView,
    selectedHistoryCode,
    setTab,
    goBack,
    guestProfile,
  } = useGuestApp();

  if (isMobile === null) {
    return (
      <div className="min-h-[100dvh] bg-[#F6F8FB] flex flex-col">
        <header className="h-16 bg-white border-b border-[#102B50]/10 px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#F0F5FC]" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-32 rounded bg-[#E6F0FD]" />
              <div className="h-2.5 w-20 rounded bg-[#F0F5FC]" />
            </div>
          </div>
        </header>
        <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-8">
          <div className="h-44 rounded-3xl bg-white border border-[#102B50]/10 animate-pulse" />
        </main>
      </div>
    );
  }

  const showMobileSubHeader =
    (tab === "profile" && profileView !== "menu") ||
    (tab === "history" && Boolean(selectedHistoryCode));

  const mobileSubTitle =
    tab === "profile"
      ? PROFILE_VIEW_TITLES[profileView]
      : selectedHistoryCode
        ? "Booking Details"
        : "Veena Driving School";

  if (isMobile) {
    const extraBookingPadding = tab === "book" ? "pb-[calc(11.5rem+env(safe-area-inset-bottom))]" : "pb-[calc(6.5rem+env(safe-area-inset-bottom))]";

    return (
      <div className="min-h-[100dvh] bg-[#F6F8FB] text-[#102B50] flex flex-col overflow-x-clip">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#102B50]/10 px-4 h-16 flex items-center justify-between gap-3">
          {showMobileSubHeader ? (
            <>
              <button
                type="button"
                onClick={goBack}
                aria-label="Go back"
                className="min-h-[44px] min-w-[44px] -ml-1.5 px-2.5 rounded-xl inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#102B50] hover:bg-[#F0F5FC] active:bg-[#E6F0FD] transition"
              >
                <ArrowLeft className="h-5 w-5" />
                <span>Back</span>
              </button>
              <span className="text-[16px] font-bold text-[#102B50] truncate">
                {mobileSubTitle}
              </span>
              <div className="h-9 w-9 rounded-lg bg-white border border-[#102B50]/10 p-1 flex items-center justify-center shrink-0">
                <Image
                  src="/images/veena-logo.png"
                  alt="Veena Driving School Logo"
                  width={28}
                  height={28}
                  className="object-contain h-full w-full"
                  priority
                />
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setTab("home")}
                className="flex items-center gap-2.5 text-left min-w-0"
              >
                <div className="h-10 w-10 rounded-xl bg-white border border-[#102B50]/10 p-1 flex items-center justify-center shrink-0">
                  <Image
                    src="/images/veena-logo.png"
                    alt="Veena Driving School Logo"
                    width={32}
                    height={32}
                    className="object-contain h-full w-full"
                    priority
                  />
                </div>
                <div className="min-w-0 leading-tight">
                  <span className="block text-[15px] font-bold text-[#102B50] truncate">
                    Veena Driving School
                  </span>
                  <span className="block text-[12px] font-medium text-[#4E607A] truncate">
                    Guest Mode • Changanassery
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab("profile")}
                aria-label={
                  guestProfile?.name
                    ? `Open Profile (${guestProfile.name})`
                    : "Open Guest Profile"
                }
                className={`h-11 w-11 rounded-full border flex items-center justify-center shrink-0 transition ${
                  tab === "profile"
                    ? "bg-[#1E5BB8] border-[#1E5BB8] text-white"
                    : "bg-[#F0F5FC] border-[#102B50]/12 text-[#102B50]"
                }`}
              >
                <User className="h-5 w-5" />
              </button>
            </>
          )}
        </header>

        <main className={`flex-1 w-full max-w-lg mx-auto px-4 pt-5 ${extraBookingPadding}`}>
          {children}
        </main>

        <nav
          aria-label="Guest navigation"
          data-testid="guest-bottom-nav"
          className="fixed bottom-0 inset-x-0 z-40 bg-white/98 backdrop-blur-md border-t border-[#102B50]/10 shadow-[0_-4px_20px_rgba(16,43,80,0.06)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="max-w-lg mx-auto grid grid-cols-4 h-[70px] px-1">
            {NAV_ITEMS.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  aria-label={item.accessibleLabel}
                  aria-current={active ? "page" : undefined}
                  data-testid={`guest-nav-${item.key}`}
                  className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[54px] px-1 rounded-xl transition ${
                    active ? "text-[#1E5BB8]" : "text-[#4E607A] hover:text-[#102B50]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 h-[3px] w-8 rounded-b-full transition-opacity ${
                      active ? "bg-[#1E5BB8] opacity-100" : "opacity-0"
                    }`}
                  />
                  <span
                    className={`px-3 py-0.5 rounded-full transition-colors ${
                      active ? "bg-[#E6F0FD]" : "bg-transparent"
                    }`}
                  >
                    {item.icon(active)}
                  </span>
                  <span
                    className={`text-[11px] leading-[1.25] truncate max-w-full ${
                      active ? "font-bold text-[#102B50]" : "font-medium text-[#4E607A]"
                    }`}
                  >
                    {item.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  // Tablet / Desktop Guest Shell (>= 768px)
  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#102B50] flex flex-col overflow-x-clip">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#102B50]/10">
        <div className="max-w-6xl mx-auto px-4 lg:px-6 h-[72px] flex items-center justify-between gap-2 lg:gap-4">
          <button
            type="button"
            onClick={() => setTab("home")}
            className="flex items-center gap-2.5 lg:gap-3 text-left shrink-0"
          >
            <div className="h-10 w-10 lg:h-11 lg:w-11 rounded-xl bg-white border border-[#102B50]/10 p-1 flex items-center justify-center shadow-[0_2px_8px_rgba(16,43,80,0.06)]">
              <Image
                src="/images/veena-logo.png"
                alt="Veena Driving School Logo"
                width={38}
                height={38}
                className="object-contain h-full w-full"
                priority
              />
            </div>
            <div className="leading-tight hidden lg:block">
              <span className="block text-[15px] font-bold text-[#102B50] whitespace-nowrap">
                Veena Driving School
              </span>
              <span className="block text-[12px] font-medium text-[#4E607A] whitespace-nowrap">
                Guest Mode • Changanassery
              </span>
            </div>
          </button>

          <nav
            aria-label="Guest desktop navigation"
            data-testid="guest-desktop-nav"
            className="flex items-center gap-1 lg:gap-1.5 bg-[#F0F5FC] p-1 lg:p-1.5 rounded-2xl border border-[#102B50]/8 min-w-0"
          >
            {NAV_ITEMS.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  aria-label={item.accessibleLabel}
                  aria-current={active ? "page" : undefined}
                  data-testid={`guest-nav-${item.key}`}
                  className={`inline-flex items-center gap-1.5 lg:gap-2 min-h-[42px] px-2.5 lg:px-4 py-2 rounded-xl text-[13px] lg:text-[14px] whitespace-nowrap transition ${
                    active
                      ? "bg-white text-[#102B50] font-bold shadow-[0_1px_4px_rgba(16,43,80,0.08)]"
                      : "text-[#4E607A] font-semibold hover:text-[#102B50]"
                  }`}
                >
                  <span className={active ? "text-[#1E5BB8]" : "text-[#4E607A]"}>
                    {item.icon(active)}
                  </span>
                  <span className="lg:hidden">{item.mobileLabel}</span>
                  <span className="hidden lg:inline">{item.desktopLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login"
              className="min-h-[42px] px-3.5 lg:px-4 py-2 rounded-xl bg-[#102B50] hover:bg-[#1E5BB8] text-white text-[13px] lg:text-[14px] font-semibold inline-flex items-center justify-center transition whitespace-nowrap no-underline"
            >
              Member Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-6 lg:px-8 py-8 lg:py-10">
        {children}
      </main>

      <footer className="border-t border-[#102B50]/10 bg-white/80 py-5 px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[13px] text-[#4E607A]">
          <span>Veena Driving School — Changanassery, Kerala, India</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setTab("profile")}
              className="hover:text-[#1E5BB8] font-medium"
            >
              School Information
            </button>
            <Link href="/" className="hover:text-[#1E5BB8] font-medium">
              Welcome Screen
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
