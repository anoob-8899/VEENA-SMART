import Link from "next/link";
import { ArrowRight, CalendarCheck, CheckCircle2, MapPin, ShieldCheck, Star } from "lucide-react";
import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { InstructorCard } from "@/components/ui/InstructorCard";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function getHomeData() {
  try {
    const [courses, instructors, reviews] = await Promise.all([
      prisma.course.findMany({ where: { isActive: true }, take: 3, orderBy: { feeAmount: "asc" } }),
      prisma.instructorProfile.findMany({
        where: { isActive: true },
        take: 3,
        include: {
          user: { select: { fullName: true, avatarUrl: true } },
          _count: { select: { students: true, bookings: true } },
        },
        orderBy: { ratingAverage: "desc" },
      }),
      prisma.instructorReview.findMany({
        where: { isModerated: false },
        take: 3,
        orderBy: { createdAt: "desc" },
        include: {
          student: { include: { user: { select: { fullName: true } } } },
          instructor: { include: { user: { select: { fullName: true } } } },
        },
      }),
    ]);
    return { courses, instructors, reviews };
  } catch {
    return { courses: [], instructors: [], reviews: [] };
  }
}

export default async function HomePage() {
  const { courses, instructors, reviews } = await getHomeData();

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-[#102B50]/[0.08] bg-white/55 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold border border-[#1E5BB8]/20">
                <MapPin className="h-3.5 w-3.5 text-[#1E5BB8]" />
                Changanassery, Kerala, India
              </span>
              <h1 className="text-3xl sm:text-5xl font-light text-[#102B50] tracking-tight leading-tight">
                Structured Driving Training with Clear Scheduling & Live Vehicle Visibility
              </h1>
              <p className="text-base sm:text-lg text-[#4E607A] max-w-2xl leading-relaxed">
                Veena Driving School provides practical H-track and road driving instruction in
                Changanassery with dedicated session booking, queue visibility, and verified skill tracking.
              </p>
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 veena-btn-primary text-sm font-semibold w-full sm:w-auto"
                >
                  Portal Sign In
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/courses"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 veena-btn-secondary text-sm font-semibold w-full sm:w-auto"
                >
                  Explore Courses
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="veena-panel p-6 space-y-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">
                  Why Train With Veena
                </h2>
                <div className="space-y-3">
                  {[
                    {
                      icon: <CalendarCheck className="h-5 w-5 text-[#1E5BB8]" />,
                      title: "Organized H-Practice Queue",
                      desc: "Clear slot assignments and live queue position so you spend less time waiting.",
                    },
                    {
                      icon: <MapPin className="h-5 w-5 text-[#1E5BB8]" />,
                      title: "Assigned Vehicle Location",
                      desc: "Check your assigned training vehicle's status and location before your session.",
                    },
                    {
                      icon: <ShieldCheck className="h-5 w-5 text-[#1E5BB8]" />,
                      title: "Verified Skill Progression",
                      desc: "Track clutch control, H-track precision, road driving, and final RTO readiness.",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-2xl bg-white/80 border border-[#102B50]/[0.06] p-4 flex items-start gap-3 shadow-xs"
                    >
                      <div className="h-10 w-10 rounded-xl bg-[#E6F0FD] flex items-center justify-center shrink-0">
                        {item.icon}
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[#102B50]">{item.title}</h3>
                        <p className="text-xs text-[#4E607A] mt-0.5 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Courses Overview */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 w-full">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">
                Training Programs
              </span>
              <h2 className="text-2xl sm:text-3xl font-light text-[#102B50] mt-1">
                Driving Courses
              </h2>
            </div>
            <Link href="/courses" className="text-sm font-semibold text-[#1E5BB8] hover:text-[#102B50] transition">
              View all courses →
            </Link>
          </div>

          {courses.length === 0 ? (
            <div className="veena-card p-8 text-center text-sm text-[#4E607A]">
              Course catalog will appear here once configured by the school administrator.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {courses.map((course) => (
                <div key={course.id} className="veena-card veena-card-hover p-6 flex flex-col justify-between gap-5">
                  <div>
                    <span className="px-2.5 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold">
                      {course.vehicleCategory.replace("_", " ")}
                    </span>
                    <h3 className="text-lg font-semibold text-[#102B50] mt-3">{course.name}</h3>
                    <p className="text-sm text-[#4E607A] mt-2 leading-relaxed">{course.description}</p>
                    <ul className="mt-4 space-y-1.5 text-xs text-[#102B50]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#1E5BB8]" />
                        {course.hPracticeSessions} H-Practice Sessions
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#1E5BB8]" />
                        {course.roadPracticeSessions} Road-Practice Sessions
                      </li>
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-[#102B50]/[0.08] flex items-center justify-between">
                    <div>
                      <p className="text-[11px] text-[#4E607A]">Course Fee</p>
                      <p className="text-lg font-semibold text-[#102B50]">
                        INR {course.feeAmount.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <Link
                      href="/contact"
                      className="px-4 py-2 veena-btn-primary text-xs font-semibold"
                    >
                      Inquire at Office
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Instructors Preview */}
        <section className="bg-white/50 backdrop-blur-md border-y border-[#102B50]/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">
                  Meet the Team
                </span>
                <h2 className="text-2xl sm:text-3xl font-light text-[#102B50] mt-1">
                  Our Driving Instructors
                </h2>
              </div>
              <Link href="/instructors" className="text-sm font-semibold text-[#1E5BB8] hover:text-[#102B50] transition">
                All instructors →
              </Link>
            </div>

            {instructors.length === 0 ? (
              <div className="veena-card p-8 text-center text-sm text-[#4E607A]">
                Instructor profiles will appear here once added by the school administrator.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {instructors.map((inst) => (
                  <InstructorCard
                    key={inst.id}
                    instructor={{
                      id: inst.id,
                      instructorCode: inst.instructorCode,
                      fullName: inst.user.fullName,
                      avatarUrl: inst.user.avatarUrl,
                      experienceYears: inst.experienceYears,
                      vehicleCategories: inst.vehicleCategories,
                      specialisations: inst.specialisations,
                      bio: inst.bio,
                      ratingAverage: inst.ratingAverage,
                      reviewCount: inst.reviewCount,
                      studentCount: inst._count.students,
                      sessionCount: inst._count.bookings,
                    }}
                    href={`/instructors/${inst.id}`}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Student Testimonials */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 w-full">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">
                Verified Feedback
              </span>
              <h2 className="text-2xl sm:text-3xl font-light text-[#102B50] mt-1">
                Student Reviews
              </h2>
            </div>
            <Link href="/reviews" className="text-sm font-semibold text-[#1E5BB8] hover:text-[#102B50] transition">
              Read all reviews →
            </Link>
          </div>

          {reviews.length === 0 ? (
            <div className="veena-card p-8 text-center text-sm text-[#4E607A]">
              Verified student reviews appear here after students attend training sessions.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {reviews.map((rev) => (
                <div key={rev.id} className="veena-card veena-card-hover p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-1 text-[#C48A20] mb-3">
                      {Array.from({ length: rev.rating }).map((_, i) => (
                        <Star key={i} className="h-4 w-4 fill-current" />
                      ))}
                    </div>
                    <p className="text-sm text-[#102B50] leading-relaxed">“{rev.comment}”</p>
                  </div>
                  <div className="pt-3 border-t border-[#102B50]/[0.08] text-xs">
                    <p className="font-semibold text-[#102B50]">{rev.student.user.fullName}</p>
                    <p className="text-[#4E607A]">
                      Instructor: {rev.instructor.user.fullName}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Admissions & Portal CTA */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-14 w-full">
          <div className="veena-panel p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 bg-gradient-to-br from-white/90 to-[#E6F0FD]/75">
            <div>
              <h2 className="text-2xl sm:text-3xl font-light text-[#102B50]">Ready to Begin Your Driving Training?</h2>
              <p className="text-sm text-[#4E607A] mt-2 max-w-xl">
                Visit the Veena Driving School office in Changanassery for admission verification and
                portal account setup. Enrolled students, instructors, and staff can sign in directly.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/login"
                className="px-6 py-3 veena-btn-primary text-sm font-semibold"
              >
                Portal Sign In
              </Link>
              <Link
                href="/contact"
                className="px-6 py-3 veena-btn-secondary text-sm font-semibold"
              >
                Contact Office
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
