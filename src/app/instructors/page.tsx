"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { InstructorCard } from "@/components/ui/InstructorCard";
import { EmptyState, LoadingState } from "@/components/ui/CommonStates";

interface PublicInstructor {
  id: string;
  instructorCode: string;
  experienceYears: number;
  vehicleCategories: string[];
  specialisations: string[];
  bio: string;
  ratingAverage: number;
  reviewCount: number;
  user: { fullName: string; avatarUrl?: string | null };
  _count: { students: number; bookings: number };
}

const CATEGORIES = ["All", "LMV", "TWO_WHEELER", "HEAVY", "LMV_MCWG"];

export default function InstructorsPage() {
  const [instructors, setInstructors] = useState<PublicInstructor[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  useEffect(() => {
    fetch("/api/public/data")
      .then((r) => r.json())
      .then((d: { instructors?: PublicInstructor[] }) => {
        setInstructors(d.instructors ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = instructors.filter((inst) => {
    const matchesSearch =
      inst.user.fullName.toLowerCase().includes(search.toLowerCase()) ||
      inst.specialisations.some((s) => s.toLowerCase().includes(search.toLowerCase()));
    const matchesCat = category === "All" || inst.vehicleCategories.includes(category);
    return matchesSearch && matchesCat;
  });

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-12 w-full space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">
              Qualified Trainers
            </span>
            <h1 className="text-3xl font-light text-[#102B50] mt-1">Our Instructors</h1>
          </div>

          {/* Search Bar */}
          <div className="relative w-full md:w-80">
            <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3.5 top-3" />
            <input
              type="search"
              placeholder="Search by instructor or skill..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 veena-input !rounded-full text-sm"
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                category === cat
                  ? "bg-[#1E5BB8] text-white shadow-xs"
                  : "veena-btn-secondary text-[#4E607A] hover:text-[#102B50]"
              }`}
            >
              {cat.replace("_", " ")}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingState label="Loading instructors..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No Instructors Found"
            description="No active instructors match your current search or category filter."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((inst) => (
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
      </main>
      <PublicFooter />
    </div>
  );
}
