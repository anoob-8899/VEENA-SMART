import Link from "next/link";
import { BrandHeader } from "./BrandHeader";

export function PublicFooter() {
  return (
    <footer className="bg-white/70 backdrop-blur-xl border-t border-[#102B50]/[0.08] text-[#102B50] mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2 space-y-3">
          <BrandHeader href="/" />
          <p className="text-sm text-[#4E607A] max-w-md leading-relaxed">
            Structured, safety-focused driver training in Changanassery, Kerala, India.
            Organized H-practice queue management, verified attendance, and transparent training progress.
          </p>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3] mb-3">
            Navigation
          </h4>
          <ul className="space-y-2 text-sm text-[#4E607A]">
            <li><Link href="/about" className="hover:text-[#1E5BB8] transition">About Us</Link></li>
            <li><Link href="/courses" className="hover:text-[#1E5BB8] transition">Courses</Link></li>
            <li><Link href="/instructors" className="hover:text-[#1E5BB8] transition">Instructors</Link></li>
            <li><Link href="/reviews" className="hover:text-[#1E5BB8] transition">Student Reviews</Link></li>
            <li><Link href="/contact" className="hover:text-[#1E5BB8] transition">Contact</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3] mb-3">
            Student Portal
          </h4>
          <ul className="space-y-2 text-sm text-[#4E607A]">
            <li><Link href="/login" className="hover:text-[#1E5BB8] transition">Portal Sign In</Link></li>
            <li><Link href="/register" className="hover:text-[#1E5BB8] transition">New Student Registration</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#102B50]/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#4E607A]">
          <span>Veena Driving School — Changanassery, Kerala, India</span>
          <span>Official Digital Training Platform</span>
        </div>
      </div>
    </footer>
  );
}
