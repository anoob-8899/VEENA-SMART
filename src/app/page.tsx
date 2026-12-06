import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CalendarCheck, Compass, LockKeyhole, ShieldCheck } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-gradient-to-br from-[#F4F8FF] via-white to-[#EAF2FE]">
      <header className="border-b border-[#102B50]/[0.08] bg-white/80 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white border border-[#102B50]/10 shadow-xs flex items-center justify-center overflow-hidden p-1">
              <Image
                src="/images/veena-logo.png"
                alt="Veena Driving School Logo"
                width={36}
                height={36}
                className="object-contain"
                priority
              />
            </div>
            <div>
              <p className="text-sm font-bold text-[#102B50] leading-tight">Veena Driving School</p>
              <p className="text-[11px] text-[#4E607A]">Changanassery, Kerala</p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold border border-[#1E5BB8]/15">
            <ShieldCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
            Veena Smart Portal
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10 sm:py-16">
        <div className="max-w-4xl w-full space-y-8">
          <div className="text-center space-y-3 max-w-2xl mx-auto">
            <div className="mx-auto h-16 w-16 rounded-2xl bg-white border border-[#102B50]/10 shadow-sm flex items-center justify-center p-2">
              <Image
                src="/images/veena-logo.png"
                alt="Veena Driving School"
                width={52}
                height={52}
                className="object-contain"
                priority
              />
            </div>
            <h1 className="text-3xl sm:text-4xl font-light text-[#102B50] tracking-tight">
              Welcome to <span className="font-semibold">Veena Smart</span>
            </h1>
            <p className="text-sm sm:text-base text-[#4E607A] leading-relaxed">
              Choose how you would like to continue — explore public slots and book as a guest, or
              sign in to your Student, Instructor, or Administrator account.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Option 1: Guest Mode */}
            <div className="veena-panel p-7 sm:p-8 flex flex-col justify-between gap-6 border border-[#1E5BB8]/15 bg-white/85 hover:border-[#1E5BB8]/35 transition">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="h-12 w-12 rounded-2xl bg-[#E6F0FD] flex items-center justify-center text-[#1E5BB8]">
                    <Compass className="h-6 w-6" />
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#E6F0FD] text-[#1E5BB8] text-[11px] font-semibold uppercase tracking-wider">
                    Public Access
                  </span>
                </div>
                <div>
                  <h2 className="text-2xl font-semibold text-[#102B50]">Guest Mode</h2>
                  <p className="text-sm text-[#4E607A] mt-2 leading-relaxed">
                    Browse driving school courses and instructors, view live H-practice and road
                    practice slot availability, book a session, and complete payment without an
                    account.
                  </p>
                </div>
                <ul className="space-y-2 text-xs text-[#4E607A]">
                  <li className="flex items-center gap-2">
                    <CalendarCheck className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                    Check H-practice &amp; road practice slots
                  </li>
                  <li className="flex items-center gap-2">
                    <CalendarCheck className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                    Book sessions &amp; pay with instant reference code
                  </li>
                </ul>
              </div>

              <Link
                href="/guest"
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 veena-btn-secondary text-sm font-semibold text-[#102B50] border border-[#102B50]/20 hover:bg-[#E6F0FD] no-underline"
              >
                Enter Guest Mode
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Option 2: Login */}
            <div className="veena-panel p-7 sm:p-8 flex flex-col justify-between gap-6 border border-[#102B50]/15 bg-white/95 hover:border-[#102B50]/35 transition">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="h-12 w-12 rounded-2xl bg-[#102B50] flex items-center justify-center text-white">
                    <LockKeyhole className="h-6 w-6" />
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#102B50]/10 text-[#102B50] text-[11px] font-semibold uppercase tracking-wider">
                    Registered Users
                  </span>
                </div>
                <div>
                  <h2 className="text-2xl font-semibold text-[#102B50]">Login</h2>
                  <p className="text-sm text-[#4E607A] mt-2 leading-relaxed">
                    Sign in with your office-issued Student ID, Instructor ID, or Administrator ID
                    and password to access your dedicated portal.
                  </p>
                </div>
                <ul className="space-y-2 text-xs text-[#4E607A]">
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#102B50] shrink-0" />
                    Student, Instructor &amp; Admin portals
                  </li>
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#102B50] shrink-0" />
                    Accounts managed exclusively by the school office
                  </li>
                </ul>
              </div>

              <Link
                href="/login"
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 veena-btn-primary text-sm font-semibold no-underline"
              >
                Login
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#102B50]/[0.08] bg-white/70 py-4 px-4 text-center text-xs text-[#4E607A]">
        © {new Date().getFullYear()} Veena Driving School, Changanassery, Kerala • All accounts are
        issued by the school office.
      </footer>
    </div>
  );
}
