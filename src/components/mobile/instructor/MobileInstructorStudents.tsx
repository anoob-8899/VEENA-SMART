"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Phone, Search } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobilePageHeader } from "@/components/mobile/MobilePrimitives";

interface AssignedStudent {
  id: string;
  studentCode: string;
  status: string;
  user: { fullName: string; phone: string; email: string };
  course?: { name: string } | null;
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
        <LoadingState label="Loading assigned students..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Assigned Students"
          description="Students assigned to you by the Admin will appear here."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((stu) => (
            <div key={stu.id} className="veena-card p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-[#1E5BB8]">
                    {stu.studentCode}
                  </span>
                  <h2 className="text-sm font-semibold text-[#102B50] truncate">
                    {stu.user.fullName}
                  </h2>
                  <p className="text-xs text-[#4E607A]">{stu.course?.name ?? "Course pending"}</p>
                </div>
                <StatusBadge status={stu.status} />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Link
                  href={`/instructor/students/${stu.id}`}
                  className="flex-1 min-h-[38px] inline-flex items-center justify-center veena-btn-primary text-xs font-semibold"
                >
                  Open Record &amp; Progress
                </Link>
                <a
                  href={`tel:${stu.user.phone}`}
                  aria-label={`Call ${stu.user.fullName}`}
                  className="min-h-[38px] px-3 veena-btn-secondary inline-flex items-center justify-center text-[#102B50]"
                >
                  <Phone className="h-4 w-4 text-[#1E5BB8]" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
