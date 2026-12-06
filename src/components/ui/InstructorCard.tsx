import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, CalendarCheck, Star, Users } from "lucide-react";

export interface InstructorCardData {
  id: string;
  instructorCode: string;
  fullName: string;
  avatarUrl?: string | null;
  experienceYears: number;
  vehicleCategories: string[];
  specialisations: string[];
  bio: string;
  ratingAverage: number;
  reviewCount: number;
  studentCount?: number;
  sessionCount?: number;
  isAvailable?: boolean;
}

export function InstructorCard({
  instructor,
  href,
  ctaLabel = "View Profile",
}: {
  instructor: InstructorCardData;
  href?: string;
  ctaLabel?: string;
}) {
  const initials = instructor.fullName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="veena-card veena-card-hover p-2.5 flex flex-col">
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-b from-[#F0F5FC] to-[#EDF2FA] aspect-[4/4.4] flex flex-col justify-between border border-white/75">
        {instructor.avatarUrl ? (
          <Image
            src={instructor.avatarUrl}
            alt={instructor.fullName}
            fill
            unoptimized
            className="object-cover"
          />
        ) : (
          <div className="flex-1 flex items-center justify-center pt-6">
            <div className="h-24 w-24 rounded-full bg-white/85 backdrop-blur-md border-4 border-white flex items-center justify-center text-2xl font-semibold text-[#102B50] shadow-[0_8px_24px_-4px_rgba(16,43,80,0.08)]">
              {initials}
            </div>
          </div>
        )}

        <div className="relative z-10 p-3 flex items-center justify-between">
          <span className="px-2.5 py-1 rounded-full bg-white/85 backdrop-blur-md border border-white/80 text-[#102B50] text-[11px] font-semibold shadow-xs">
            {instructor.experienceYears} yrs exp
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 backdrop-blur-md border border-white/80 text-[#102B50] text-[11px] font-semibold shadow-xs">
            <Star className="h-3 w-3 fill-[#C48A20] text-[#C48A20]" />
            {instructor.ratingAverage.toFixed(1)} ({instructor.reviewCount})
          </span>
        </div>

        <div className="relative z-10 mt-auto m-2 rounded-2xl bg-white/78 backdrop-blur-xl border border-white/85 p-3.5 text-[#102B50] shadow-[0_8px_24px_-6px_rgba(16,43,80,0.08)]">
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-semibold tracking-tight truncate">{instructor.fullName}</h3>
            <BadgeCheck className="h-4 w-4 text-[#1E5BB8] shrink-0" />
          </div>
          <p className="text-xs text-[#4E607A] line-clamp-2 mt-1 leading-relaxed">
            {instructor.bio}
          </p>

          <div className="mt-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-xs text-[#4E607A] font-medium">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#1E5BB8]" />
                {instructor.studentCount ?? 0}
              </span>
              <span className="inline-flex items-center gap-1">
                <CalendarCheck className="h-3.5 w-3.5 text-[#4E607A]" />
                {instructor.sessionCount ?? 0}
              </span>
            </div>

            {href ? (
              <Link
                href={href}
                className="px-4 py-1.5 rounded-full bg-[#1E5BB8] hover:bg-[#102B50] text-white text-xs font-semibold transition shrink-0 shadow-xs"
              >
                {ctaLabel}
              </Link>
            ) : (
              <span className="px-3 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold">
                {instructor.vehicleCategories.join(", ")}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
