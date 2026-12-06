"use client";

import { useCallback, useEffect, useState } from "react";
import { Edit3, Plus } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobilePageHeader,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";
import {
  correctAttendanceRecord,
  markAttendanceRecord,
  type AttendanceStatusValue,
} from "@/lib/portal/attendance";

interface AttendanceItem {
  id: string;
  date: string;
  status: AttendanceStatusValue;
  acknowledgement?: string | null;
  correctionNote?: string | null;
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
  student: { user: { fullName: string } };
}

export function MobileInstructorAttendance() {
  const [records, setRecords] = useState<AttendanceItem[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [completedSessions, setCompletedSessions] = useState<CompletedSession[]>([]);
  const [tab, setTab] = useState<"history" | "completed">("history");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [markOpen, setMarkOpen] = useState(false);
  const [form, setForm] = useState({
    studentId: "",
    date: new Date().toISOString().slice(0, 10),
    status: "PRESENT" as AttendanceStatusValue,
    acknowledgement: "",
  });

  const [correctTarget, setCorrectTarget] = useState<AttendanceItem | null>(null);
  const [correctForm, setCorrectForm] = useState({
    status: "PRESENT" as AttendanceStatusValue,
    acknowledgement: "",
    correctionNote: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const fetchAttendance = useCallback(async () => {
    const [aRes, sRes, bRes] = await Promise.all([
      fetch("/api/attendance"),
      fetch("/api/instructor/students"),
      fetch("/api/bookings?status=COMPLETED"),
    ]);
    if (!aRes.ok) throw new Error("Failed to load attendance.");
    const aJson = (await aRes.json()) as { records: AttendanceItem[] };
    const sList = sRes.ok ? ((await sRes.json()) as { students: StudentOption[] }).students : [];
    const bList = bRes.ok ? ((await bRes.json()) as { bookings: CompletedSession[] }).bookings : [];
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
      if (res.students[0]) {
        setForm((f) => (f.studentId ? f : { ...f, studentId: res.students[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchAttendance]);

  useEffect(() => {
    let active = true;
    fetchAttendance()
      .then((res) => {
        if (!active) return;
        setRecords(res.records);
        setStudents(res.students);
        setCompletedSessions(res.completedSessions);
        if (res.students[0]) {
          setForm((f) => (f.studentId ? f : { ...f, studentId: res.students[0].id }));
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

  async function handleMark(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await markAttendanceRecord(form);
      setMarkOpen(false);
      setForm((f) => ({ ...f, acknowledgement: "" }));
      setActionSuccess("Attendance recorded.");
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to submit attendance.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCorrect(e: React.FormEvent) {
    e.preventDefault();
    if (!correctTarget) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await correctAttendanceRecord({
        id: correctTarget.id,
        status: correctForm.status,
        correctionNote: correctForm.correctionNote,
        acknowledgement: correctForm.acknowledgement || null,
      });
      setCorrectTarget(null);
      setActionSuccess("Attendance corrected with audit note.");
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to correct attendance.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="mobile-instructor-attendance">
      <MobilePageHeader
        title="Attendance"
        subtitle="Mark or correct attendance for assigned students."
        action={
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setMarkOpen(true);
            }}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 veena-btn-primary text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Mark Attendance
          </button>
        }
      />

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-[#B83B37]">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-3.5 py-2.5 text-xs font-semibold text-[#102B50]">
          {actionSuccess}
        </div>
      )}

      <MobilePillTabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "history", label: "Attendance Register", count: records.length },
          { key: "completed", label: "Completed Sessions", count: completedSessions.length },
        ]}
      />

      {loading ? (
        <LoadingState label="Loading attendance..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : tab === "history" ? (
        records.length === 0 ? (
          <EmptyState title="No Attendance Marked" description="Tap Mark Attendance above." />
        ) : (
          <div className="space-y-2.5">
            {records.map((r) => (
              <div key={r.id} className="veena-card p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#102B50]">{r.student.user.fullName}</p>
                    <p className="text-[11px] text-[#4E607A]">
                      {new Date(r.date).toLocaleDateString()}
                      {r.booking ? ` • ${r.booking.bookingCode}` : ""}
                      {r.acknowledgement ? ` • Ack: ${r.acknowledgement}` : ""}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                {r.correctionNote && (
                  <p className="text-[11px] text-[#4E607A] bg-[#F0F5FC] rounded-xl px-2.5 py-1">
                    Correction: {r.correctionNote}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setCorrectTarget(r);
                    setCorrectForm({
                      status: r.status,
                      acknowledgement: r.acknowledgement ?? "",
                      correctionNote: r.correctionNote ?? "",
                    });
                  }}
                  className="w-full min-h-[36px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5 text-[#1E5BB8]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Correct Entry
                </button>
              </div>
            ))}
          </div>
        )
      ) : completedSessions.length === 0 ? (
        <EmptyState title="No Completed Sessions" description="Completed sessions appear here." />
      ) : (
        <div className="space-y-2.5">
          {completedSessions.map((c) => (
            <div key={c.id} className="veena-card p-3.5 flex items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-[#102B50]">{c.student.user.fullName}</p>
                <p className="text-[11px] text-[#4E607A]">
                  {c.sessionType.replace("_", " ")} • {new Date(c.scheduledDate).toLocaleDateString()}{" "}
                  {c.startTime}
                </p>
              </div>
              <StatusBadge status="COMPLETED" />
            </div>
          ))}
        </div>
      )}

      {/* Mark Attendance Sheet */}
      <MobileBottomSheet
        open={markOpen}
        onClose={() => setMarkOpen(false)}
        title="Mark Student Attendance"
      >
        <form onSubmit={handleMark} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Student</label>
            <select
              required
              value={form.studentId}
              onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="">Select Student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Date</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as AttendanceStatusValue })
                }
                className="w-full px-3 py-2.5 veena-input text-sm"
              >
                <option value="PRESENT">Present</option>
                <option value="LATE">Late</option>
                <option value="ABSENT">Absent</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Acknowledgement / Initials
            </label>
            <input
              placeholder="Optional student initials"
              value={form.acknowledgement}
              onChange={(e) => setForm({ ...form, acknowledgement: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Save Attendance"}
          </button>
        </form>
      </MobileBottomSheet>

      {/* Correct Attendance Sheet */}
      <MobileBottomSheet
        open={correctTarget !== null}
        onClose={() => setCorrectTarget(null)}
        title="Correct Attendance Entry"
        subtitle={correctTarget?.student.user.fullName}
      >
        <form onSubmit={handleCorrect} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Corrected Status
            </label>
            <select
              value={correctForm.status}
              onChange={(e) =>
                setCorrectForm({
                  ...correctForm,
                  status: e.target.value as AttendanceStatusValue,
                })
              }
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="PRESENT">Present</option>
              <option value="LATE">Late</option>
              <option value="ABSENT">Absent</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Acknowledgement
            </label>
            <input
              value={correctForm.acknowledgement}
              onChange={(e) =>
                setCorrectForm({ ...correctForm, acknowledgement: e.target.value })
              }
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Correction Reason (Required)
            </label>
            <textarea
              required
              minLength={2}
              rows={3}
              placeholder="Explain why this record was updated..."
              value={correctForm.correctionNote}
              onChange={(e) =>
                setCorrectForm({ ...correctForm, correctionNote: e.target.value })
              }
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {submitting ? "Updating..." : "Save Correction"}
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
