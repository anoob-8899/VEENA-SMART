import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  const courses = await prisma.course.findMany({ where: { isActive: true }, orderBy: { feeAmount: "asc" } }).catch(() => []);

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-12 w-full space-y-8">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">Training Programs</span>
          <h1 className="text-3xl font-light text-[#102B50] mt-1">Courses at Veena Driving School</h1>
          <p className="text-sm text-[#4E607A] mt-2 max-w-2xl">
            Choose a training program tailored to your licence category. All courses include structured
            H-practice and road-practice sessions.
          </p>
        </div>

        {courses.length === 0 ? (
          <div className="veena-card p-10 text-center text-sm text-[#4E607A]">
            Courses will be displayed here once configured in the database.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {courses.map((course) => (
              <div key={course.id} className="veena-card veena-card-hover p-6 flex flex-col justify-between gap-6">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold">
                      {course.vehicleCategory.replace("_", " ")}
                    </span>
                    <span className="text-xs font-semibold text-[#4E607A]">{course.durationDays} days</span>
                  </div>
                  <h2 className="text-xl font-semibold text-[#102B50] mt-3">{course.name}</h2>
                  <p className="text-sm text-[#4E607A] mt-2 leading-relaxed">{course.description}</p>
                  <ul className="mt-4 space-y-2 text-xs text-[#102B50]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#1E5BB8]" />
                      {course.hPracticeSessions} H-Practice Track Sessions
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#1E5BB8]" />
                      {course.roadPracticeSessions} Road-Practice Sessions
                    </li>
                  </ul>
                </div>

                <div className="pt-4 border-t border-[#102B50]/[0.06] flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-[#4E607A]">Course Fee</p>
                    <p className="text-xl font-semibold text-[#102B50]">
                      INR {course.feeAmount.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <Link
                    href="/contact"
                    className="px-5 py-2.5 veena-btn-primary text-xs font-semibold"
                  >
                    Inquire at Office
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
