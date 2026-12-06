"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface AttendanceRow {
  id: string;
  date: string;
  status: string;
  acknowledgement?: string | null;
  correctionNote?: string | null;
  student: { user: { fullName: string } };
  instructor: { user: { fullName: string } };
  booking?: { bookingCode: string; sessionType: string } | null;
  markedBy: { fullName: string };
}

export default function AdminAttendancePage() {
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/attendance");
      if (!res.ok) throw new Error("Failed to load attendance records.");
      setRecords(((await res.json()) as { records: AttendanceRow[] }).records);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/attendance")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load attendance records.");
        return (await res.json()) as { records: AttendanceRow[] };
      })
      .then((data) => {
        if (active) setRecords(data.records);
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Attendance Management</h1>
          <p className="text-sm text-[#4E607A]">
            Digital attendance register with instructor marking and audit-tracked corrections.
          </p>
        </div>
        <a
          href="/api/admin/reports/export?type=attendance"
          className="px-4 py-2 veena-btn-secondary text-xs font-semibold"
        >
          Export Attendance CSV
        </a>
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : records.length === 0 ? (
        <EmptyState title="No Attendance Records" description="Attendance marked by instructors will appear here." />
      ) : (
        <div className="veena-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F0F5FC]/80 border-b border-[#102B50]/[0.06] text-[#4E607A]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Instructor</th>
                  <th className="py-3 px-4 font-semibold">Session</th>
                  <th className="py-3 px-4 font-semibold">Acknowledgement</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#102B50]/[0.06]">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-white/50 transition">
                    <td className="py-3 px-4 font-semibold text-[#102B50]">
                      {new Date(r.date).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-[#102B50]">{r.student.user.fullName}</td>
                    <td className="py-3 px-4 text-[#4E607A]">{r.instructor.user.fullName}</td>
                    <td className="py-3 px-4 text-[#4E607A]">
                      {r.booking ? `${r.booking.bookingCode} (${r.booking.sessionType})` : "General"}
                    </td>
                    <td className="py-3 px-4 text-[#4E607A]">{r.acknowledgement ?? "—"}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
