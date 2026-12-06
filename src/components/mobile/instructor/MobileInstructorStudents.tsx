"use client";

import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/ui/CommonStates";
import { MobilePageHeader } from "@/components/mobile/MobilePrimitives";
import { MiniProfileCardSkeleton } from "@/components/profile/MiniProfileCard";
import { StudentMiniProfileCard } from "@/components/profile/StudentMiniProfileCard";
import type { StudentProfileCardData } from "@/lib/portal/student-profile-card";

interface AssignedStudent {
  id: string;
  studentCode: string;
  status: string;
  approvedAt?: string | null;
  address?: string | null;
  twoWheelerTestDate?: string | null;
  fourWheelerTestDate?: string | null;
  user: { fullName: string; phone: string; email: string; avatarUrl?: string | null };
  course?: {
    name: string;
    vehicleCategory?: string | null;
    hPracticeSessions?: number;
    roadPracticeSessions?: number;
  } | null;
  profileCard?: StudentProfileCardData;
}

export function MobileInstructorStudents() {
  const [students, setStudents] = useState<AssignedStudent[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/instructor/students");
      if (!res.ok) throw new Error("Failed to fetch assigned students.");
      setStudents(((await res.json()) as { students: AssignedStudent[] }).students);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/instructor/students")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to fetch assigned students.");
        return (await res.json()) as { students: AssignedStudent[] };
      })
      .then((data) => {
        if (active) setStudents(data.students);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = students.filter(
    (s) =>
      s.user.fullName.toLowerCase().includes(search.toLowerCase()) ||
      s.studentCode.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4" data-testid="mobile-instructor-students">
      <MobilePageHeader
        title="My Assigned Students"
        subtitle="Tap a student to update skill progress or inspect licence docs."
        action={
          <div className="relative w-full">
            <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
            <input
              type="search"
              placeholder="Search name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 veena-input text-sm"
            />
          </div>
        }
      />

      {loading ? (
        <MiniProfileCardSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Assigned Students"
          description="Students assigned to you by the Admin will appear here."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((stu) => (
            <StudentMiniProfileCard
              key={stu.id}
              student={stu}
              profileHref={`/instructor/students/${stu.id}`}
              testId={`mobile-instructor-student-card-${stu.id}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
