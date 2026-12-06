"use client";

import { useCallback, useEffect, useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface AttendanceItem {
  id: string;
  date: string;
  status: string;
  acknowledgement?: string | null;
  student: { user: { fullName: string } };
  booking?: { bookingCode: string; sessionType: string } | null;
}

interface StudentOption {
  id: string;
  user: { fullName: string };
}

interface CompletedSession {
  id: string;
  bookingCode: string;
  sessionType: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  student: { user: { fullName: string } };
}

export function DesktopInstructorAttendance() {
  const [records, setRecords] = useState<AttendanceItem[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [completedSessions, setCompletedSessions] = useState<CompletedSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [form, setForm] = useState({
    studentId: "",
    date: new Date().toISOString().slice(0, 10),
    status: "PRESENT",
    acknowledgement: "",
  });

  const fetchAttendance = useCallback(async () => {
    const [aRes, sRes, bRes] = await Promise.all([
      fetch("/api/attendance"),
      fetch("/api/instructor/students"),
      fetch("/api/bookings?status=COMPLETED"),
    ]);
    if (!aRes.ok) throw new Error("Failed to load attendance.");
    const aJson = (await aRes.json()) as { records: AttendanceItem[] };
    const sList = sRes.ok
      ? ((await sRes.json()) as { students: StudentOption[] }).students
      : [];
    const bList = bRes.ok
      ? ((await bRes.json()) as { bookings: CompletedSession[] }).bookings
      : [];
    return { records: aJson.records, students: sList, completedSessions: bList };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAttendance();
      setRecords(res.records);
      setStudents(res.students);
      setCompletedSessions(res.completedSessions);
      if (res.students[0] && !form.studentId) {
        setForm((f) => ({ ...f, studentId: res.students[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchAttendance, form.studentId]);

  useEffect(() => {
    let active = true;
    fetchAttendance()
      .then((res) => {
        if (active) {
          setRecords(res.records);
          setStudents(res.students);
          setCompletedSessions(res.completedSessions);
          setForm((f) => (res.students[0] && !f.studentId ? { ...f, studentId: res.students[0].id } : f));
          setError(null);
        }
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
  }, [fetchAttendance]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    const res = await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm((f) => ({ ...f, acknowledgement: "" }));
      load();
    } else {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setSubmitError(errJson.error ?? "Failed to submit attendance.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light text-[#102B50]">Session Attendance & Completed History</h1>
        <p className="text-sm text-[#4E607A]">
          Mark assigned students present, absent, or late with an audit trail.
        </p>
      </div>

      {submitError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 text-xs font-semibold text-[#B83B37]">
          {submitError}
        </div>
      )}

      <form onSubmit={submit} className="veena-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <select
          required
          value={form.studentId}
          onChange={(e) => setForm({ ...form, studentId: e.target.value })}
          className="px-3 py-2 veena-input text-sm"
        >
          <option value="">Select Student...</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.user.fullName}
            </option>
          ))}
        </select>
        <input
          type="date"
          required
          value={form.date}
          onChange={(e) => setForm({ ...form, date: e.target.value })}
          className="px-3 py-2 veena-input text-sm"
        />
        <select
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value })}
          className="px-3 py-2 veena-input text-sm"
        >
          <option value="PRESENT">Present</option>
          <option value="LATE">Late</option>
          <option value="ABSENT">Absent</option>
        </select>
        <input
          placeholder="Student initials / ack"
          value={form.acknowledgement}
          onChange={(e) => setForm({ ...form, acknowledgement: e.target.value })}
          className="px-3 py-2 veena-input text-sm"
        />
        <button type="submit" className="px-4 py-2 veena-btn-primary text-xs font-semibold">
          Submit Attendance
        </button>
      </form>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 veena-card overflow-hidden">
            <div className="px-4 py-3 border-b border-[#102B50]/[0.06]">
              <h2 className="text-sm font-semibold text-[#102B50]">Attendance History</h2>
            </div>
            {records.length === 0 ? (
              <EmptyState title="No Attendance Marked" description="Submit attendance above." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F0F5FC]/80 border-b border-[#102B50]/[0.06] text-[#4E607A]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Student</th>
                      <th className="py-3 px-4 font-semibold">Booking</th>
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
                        <td className="py-3 px-4 text-[#4E607A]">
                          {r.booking?.bookingCode ?? r.acknowledgement ?? "—"}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 veena-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#102B50]">
              Completed Session History ({completedSessions.length})
            </h2>
            {completedSessions.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No completed sessions yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {completedSessions.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#F0F5FC]/80 border border-white/80 p-3 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#102B50]">{c.student.user.fullName}</p>
                      <p className="text-[11px] text-[#4E607A]">
                        {c.sessionType.replace("_", " ")} • {new Date(c.scheduledDate).toLocaleDateString()} {c.startTime}
                      </p>
                    </div>
                    <StatusBadge status="COMPLETED" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
