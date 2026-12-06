"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface AssignedStudent {
  id: string;
  studentCode: string;
  status: string;
  user: { fullName: string; phone: string; email: string };
  course?: { name: string } | null;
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
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <EmptyState title="No Assigned Students" description="Students assigned to you by the Admin will appear here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((stu) => (
            <Link
              key={stu.id}
              href={`/instructor/students/${stu.id}`}
              className="veena-card veena-card-hover p-5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[#1E5BB8]">{stu.studentCode}</span>
                  <h3 className="text-base font-semibold text-[#102B50] mt-0.5">{stu.user.fullName}</h3>
                  <p className="text-xs text-[#4E607A] mt-0.5">{stu.user.phone}</p>
                </div>
                <StatusBadge status={stu.status} />
              </div>
              <div className="pt-3 border-t border-[#102B50]/[0.06] flex items-center justify-between text-xs">
                <span className="text-[#4E607A]">{stu.course?.name ?? "Course pending"}</span>
                <span className="font-semibold text-[#1E5BB8]">Open Record →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
