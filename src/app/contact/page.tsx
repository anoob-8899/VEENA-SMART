import Link from "next/link";
import { Building2, Clock, MapPin } from "lucide-react";
import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";

export default function ContactPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />
      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 py-12 w-full space-y-6">
        <div className="veena-panel p-8 space-y-6">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">
              Visit Our Office
            </span>
            <h1 className="text-3xl font-light text-[#102B50] mt-1">
              Contact Veena Driving School
            </h1>
            <p className="text-sm text-[#4E607A] mt-2">
              For admission inquiries, document verification, and office fee payments, visit our
              Changanassery office or register online through the student portal.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-white/80 bg-[#F0F5FC]/85 p-5 space-y-2">
              <MapPin className="h-5 w-5 text-[#1E5BB8]" />
              <h2 className="text-sm font-semibold text-[#102B50]">Location</h2>
              <p className="text-xs text-[#4E607A]">Changanassery, Kerala, India</p>
            </div>
            <div className="rounded-2xl border border-white/80 bg-[#F0F5FC]/85 p-5 space-y-2">
              <Building2 className="h-5 w-5 text-[#1E5BB8]" />
              <h2 className="text-sm font-semibold text-[#102B50]">Admissions & Fees</h2>
              <p className="text-xs text-[#4E607A]">
                Office verification & manual fee receipts available during school hours.
              </p>
            </div>
            <div className="rounded-2xl border border-white/80 bg-[#F0F5FC]/85 p-5 space-y-2">
              <Clock className="h-5 w-5 text-[#1E5BB8]" />
              <h2 className="text-sm font-semibold text-[#102B50]">Training Sessions</h2>
              <p className="text-xs text-[#4E607A]">
                Morning & scheduled H-practice and road-practice slots managed via portal.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="px-5 py-2.5 veena-btn-primary text-xs font-semibold"
            >
              Register as a Student
            </Link>
            <Link
              href="/login"
              className="px-5 py-2.5 veena-btn-secondary text-xs font-semibold"
            >
              Existing Student Login
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
