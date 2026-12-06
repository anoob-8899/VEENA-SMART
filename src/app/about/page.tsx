import type { Metadata } from "next";
import Link from "next/link";
import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { CheckCircle2, MapPin, ShieldCheck, Users } from "lucide-react";

export const metadata: Metadata = {
  title: "About Us — Veena Driving School",
  description:
    "Learn about Veena Driving School in Changanassery, Kerala — structured H-practice, dedicated instructors, and transparent digital training records.",
};

export default function AboutPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 w-full space-y-10">
        <div className="veena-panel p-8 sm:p-10 space-y-5">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold border border-[#1E5BB8]/20">
            <MapPin className="h-3.5 w-3.5 text-[#1E5BB8]" />
            Changanassery, Kerala, India
          </span>
          <h1 className="text-3xl sm:text-4xl font-light text-[#102B50] tracking-tight">
            About Veena Driving School
          </h1>
          <p className="text-base text-[#4E607A] max-w-3xl leading-relaxed">
            Veena Driving School serves learners in Changanassery, Kerala with structured practical
            and road-safety instruction across Light Motor Vehicles (LMV) and Two-Wheelers.
          </p>
          <p className="text-sm text-[#102B50] max-w-3xl leading-relaxed">
            Our digital platform brings clarity to daily training operations—replacing informal
            waiting queues with transparent H-practice slot capacity, verified attendance records,
            and assigned vehicle location visibility.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: <CheckCircle2 className="h-5 w-5 text-[#1E5BB8]" />,
              title: "Structured H-Practice",
              body: "Track capacity is actively managed so learners know when the track is occupied and their exact queue position.",
            },
            {
              icon: <Users className="h-5 w-5 text-[#1E5BB8]" />,
              title: "Dedicated Instructors",
              body: "Each learner is paired with an assigned instructor who tracks skill progression across 9 core competencies.",
            },
            {
              icon: <ShieldCheck className="h-5 w-5 text-[#1E5BB8]" />,
              title: "Transparent Records",
              body: "Attendance, session bookings, and office fee receipts are maintained in one auditable portal.",
            },
          ].map((card) => (
            <div key={card.title} className="veena-card veena-card-hover p-6 space-y-3">
              <div className="h-10 w-10 rounded-xl bg-[#E6F0FD] flex items-center justify-center">
                {card.icon}
              </div>
              <h2 className="text-base font-semibold text-[#102B50]">{card.title}</h2>
              <p className="text-sm text-[#4E607A] leading-relaxed">{card.body}</p>
            </div>
          ))}
        </div>

        <div className="veena-panel p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 bg-gradient-to-br from-white/90 to-[#E6F0FD]/75">
          <div>
            <h2 className="text-xl sm:text-2xl font-light text-[#102B50]">
              Ready to Start Your Training?
            </h2>
            <p className="text-sm text-[#4E607A] mt-1">
              Explore our driving courses or visit our Changanassery office for enrollment.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/courses" className="px-5 py-2.5 veena-btn-secondary text-sm font-semibold">
              Explore Courses
            </Link>
            <Link href="/contact" className="px-5 py-2.5 veena-btn-primary text-sm font-semibold">
              Contact Office
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
