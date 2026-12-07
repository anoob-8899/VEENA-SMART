"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/ui/CommonStates";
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
  user: {
    fullName: string;
    phone: string;
    email: string;
    avatarUrl?: string | null;
  };
  course?: {
    name: string;
    vehicleCategory?: string | null;
    hPracticeSessions?: number | null;
    roadPracticeSessions?: number | null;
  } | null;
  profileCard?: StudentProfileCardData;
}

export function DesktopInstructorStudents() {
  const [students, setStudents] = useState<AssignedStudent[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchStudents() {
    const res = await fetch("/api/instructor/students");
    if (!res.ok) throw new Error("Failed to fetch assigned students.");
    return ((await res.json()) as { students: AssignedStudent[] }).students;
  }

  async function load() {
    setLoading(true);
    try {
      setStudents(await fetchStudents());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchStudents()
      .then((data) => {
        if (active) setStudents(data);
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">My Assigned Students</h1>
          <p className="text-sm text-[#4E607A]">
            Open student records to review training progress and add training remarks.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
          <input
            type="search"
            placeholder="Search my students..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 veena-input text-sm"
          />
        </div>
      </div>

      {loading ? (
        <MiniProfileCardSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <EmptyState title="No Assigned Students" description="Students assigned to you by the Admin will appear here." />
      ) : (
        <div className="space-y-5 max-w-[820px]" data-testid="instructor-students-card-list">
          {filtered.map((stu) => (
            <StudentMiniProfileCard
              key={stu.id}
              student={stu}
              profileHref={`/instructor/students/${stu.id}`}
              testId={`instructor-student-card-${stu.id}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
