import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, Briefcase, Car, Star, Users } from "lucide-react";
import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { getCachedVerifiedSession } from "@/lib/page-auth";
import { getOptimizedAvatarUrl } from "@/lib/portal/student-profile-card";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function InstructorProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const resolvedSearch = searchParams ? await searchParams : {};
  const { session } = await getCachedVerifiedSession();
  const fromAdmin = resolvedSearch.from === "admin" && session?.role === "ADMIN";
  const backHref = fromAdmin ? "/admin/instructors" : "/instructors";
  const backLabel = fromAdmin ? "Back to Admin Instructors" : "Back to Instructors";

  const instructor = await prisma.instructorProfile
    .findUnique({
      where: { id },
      include: {
        user: { select: { fullName: true, avatarUrl: true } },
        vehicles: { select: { registrationNumber: true, makeModel: true, status: true } },
        reviews: {
          where: { isModerated: false },
          orderBy: { createdAt: "desc" },
          include: { student: { include: { user: { select: { fullName: true } } } } },
        },
        _count: { select: { students: true, bookings: true } },
      },
    })
    .catch(() => null);

  if (!instructor) {
    notFound();
  }

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-10 w-full space-y-6">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#102B50] hover:text-[#1E5BB8] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </Link>

        {/* Hero Profile Card */}
        <div className="veena-panel p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              {getOptimizedAvatarUrl(instructor.user.avatarUrl) ? (
                <div className="h-20 w-20 rounded-full p-[3px] bg-gradient-to-br from-[#2B7AE4] to-[#1E5BB8] shrink-0 shadow-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getOptimizedAvatarUrl(instructor.user.avatarUrl)!}
                    alt={instructor.user.fullName}
                    className="h-full w-full rounded-full object-cover bg-white p-[2px]"
                  />
                </div>
              ) : (
                <div className="h-20 w-20 rounded-full bg-[#E6F0FD] text-[#102B50] border-2 border-white flex items-center justify-center text-2xl font-semibold shrink-0 shadow-xs">
                  {instructor.user.fullName
                    .split(" ")
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-xs font-semibold text-[#1E5BB8]">
                  {instructor.specialisations[0] ?? "Driving Instructor"}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <h1 className="text-2xl font-light text-[#102B50]">{instructor.user.fullName}</h1>
                  <BadgeCheck className="h-5 w-5 text-[#1E5BB8]" />
                </div>
                <p className="text-xs text-[#4E607A] mt-1">
                  Categories: {instructor.vehicleCategories.join(", ")} • {instructor.instructorCode}
                </p>
              </div>
            </div>

            <Link
              href="/contact"
              className="px-5 py-2.5 veena-btn-primary !rounded-full text-xs font-semibold text-center"
            >
              Inquire at Office
            </Link>
          </div>

          {/* 3 Stat Boxes */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-4">
              <Briefcase className="h-4 w-4 text-[#1E5BB8] mb-1.5" />
              <p className="text-lg font-semibold text-[#102B50]">{instructor.experienceYears} Years</p>
              <p className="text-xs text-[#4E607A]">Experience</p>
            </div>
            <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-4">
              <Star className="h-4 w-4 text-[#C48A20] mb-1.5" />
              <p className="text-lg font-semibold text-[#102B50]">{instructor.ratingAverage.toFixed(1)}</p>
              <p className="text-xs text-[#4E607A]">{instructor.reviewCount} Reviews</p>
            </div>
            <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-4">
              <Users className="h-4 w-4 text-[#1E5BB8] mb-1.5" />
              <p className="text-lg font-semibold text-[#102B50]">{instructor._count.students}+</p>
              <p className="text-xs text-[#4E607A]">Students</p>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-[#102B50]">About</h2>
            <p className="text-sm text-[#4E607A] leading-relaxed">{instructor.bio}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              {instructor.specialisations.map((s) => (
                <span
                  key={s}
                  className="px-3 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>

          {instructor.vehicles.length > 0 && (
            <div className="pt-4 border-t border-[#102B50]/[0.06]">
              <h2 className="text-sm font-semibold text-[#102B50] mb-3">Assigned Training Vehicles</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {instructor.vehicles.map((v) => (
                  <div
                    key={v.registrationNumber}
                    className="rounded-2xl border border-white/80 bg-[#F0F5FC]/80 p-3 flex items-center gap-3"
                  >
                    <Car className="h-5 w-5 text-[#1E5BB8]" />
                    <div>
                      <p className="text-xs font-semibold text-[#102B50]">{v.registrationNumber}</p>
                      <p className="text-xs text-[#4E607A]">{v.makeModel}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Reviews Section */}
        <div className="veena-card p-6 sm:p-8 space-y-4">
          <h2 className="text-lg font-medium text-[#102B50]">
            Verified Student Reviews ({instructor.reviews.length})
          </h2>
          {instructor.reviews.length === 0 ? (
            <p className="text-sm text-[#4E607A]">No reviews submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {instructor.reviews.map((rev) => (
                <div key={rev.id} className="rounded-2xl bg-white/60 border border-white/80 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#102B50]">
                      {rev.student.user.fullName}
                    </span>
                    <div className="flex items-center gap-1 text-[#C48A20]">
                      {Array.from({ length: rev.rating }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                  </div>
                  <p className="text-sm text-[#102B50]">{rev.comment}</p>
                  {rev.adminResponse && (
                    <p className="text-xs bg-[#E6F0FD]/70 text-[#102B50] p-2.5 rounded-xl">
                      School Response: {rev.adminResponse}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
