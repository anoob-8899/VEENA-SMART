"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Edit3, Plus } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobileBottomSheet, MobilePageHeader } from "@/components/mobile/MobilePrimitives";
import {
  correctAttendanceRecord,
  markAttendanceRecord,
  type AttendanceStatusValue,
} from "@/lib/portal/attendance";

interface AttendanceRow {
  id: string;
  date: string;
  status: AttendanceStatusValue;
  acknowledgement?: string | null;
  correctionNote?: string | null;
  student: { user: { fullName: string } };
  instructor: { user: { fullName: string } };
  booking?: { bookingCode: string; sessionType: string } | null;
}

export function MobileAdminAttendance() {
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [students, setStudents] = useState<
    Array<{ id: string; user: { fullName: string }; assignedInstructor?: { id: string } | null }>
  >([]);
  const [instructors, setInstructors] = useState<Array<{ id: string; user: { fullName: string } }>>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [markOpen, setMarkOpen] = useState(false);
  const [markForm, setMarkForm] = useState({
    studentId: "",
    instructorId: "",
    date: new Date().toISOString().slice(0, 10),
    status: "PRESENT" as AttendanceStatusValue,
    acknowledgement: "",
  });

  const [correctTarget, setCorrectTarget] = useState<AttendanceRow | null>(null);
  const [correctForm, setCorrectForm] = useState({
    status: "PRESENT" as AttendanceStatusValue,
    acknowledgement: "",
    correctionNote: "",
  });

  const fetchAll = useCallback(async () => {
    const [aRes, sRes, iRes] = await Promise.all([
      fetch("/api/attendance"),
      fetch("/api/admin/students"),
      fetch("/api/admin/instructors"),
    ]);
    if (!aRes.ok) throw new Error("Failed to load attendance.");
    const recs = ((await aRes.json()) as { records: AttendanceRow[] }).records;
    const stuList = sRes.ok
      ? ((await sRes.json()) as {
          students: Array<{
            id: string;
            user: { fullName: string };
            assignedInstructor?: { id: string } | null;
          }>;
        }).students
      : [];
    const instList = iRes.ok
      ? ((await iRes.json()) as {
          instructors: Array<{ id: string; user: { fullName: string } }>;
        }).instructors
      : [];
    return { recs, stuList, instList };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { recs, stuList, instList } = await fetchAll();
      setRecords(recs);
      setStudents(stuList);
      setInstructors(instList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(({ recs, stuList, instList }) => {
        if (!active) return;
        setRecords(recs);
        setStudents(stuList);
        setInstructors(instList);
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
  }, [fetchAll]);

  async function handleMark(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    try {
      await markAttendanceRecord(markForm);
      setMarkOpen(false);
      setActionSuccess("Attendance recorded.");
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to mark attendance.");
    }
  }

  async function handleCorrect(e: React.FormEvent) {
    e.preventDefault();
    if (!correctTarget) return;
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
      setActionSuccess("Attendance corrected.");
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to correct attendance.");
    }
  }

  return (
    <div className="space-y-4" data-testid="mobile-admin-attendance">
      <MobilePageHeader
        title="Attendance Register"
        subtitle="Mark or correct attendance with audit history."
        action={
          <div className="flex items-center gap-2 w-full">
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setMarkOpen(true);
              }}
              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 veena-btn-primary text-xs font-semibold"
            >
              <Plus className="h-4 w-4" />
              Mark Entry
            </button>
            <a
              href="/api/admin/reports/export?type=attendance"
              className="min-h-[40px] px-3.5 veena-btn-secondary inline-flex items-center gap-1.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5 text-[#1E5BB8]" />
              CSV
            </a>
          </div>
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

      {loading ? (
        <LoadingState label="Loading attendance..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : records.length === 0 ? (
        <EmptyState title="No Attendance Records" description="Records appear here once marked." />
      ) : (
        <div className="space-y-2.5">
          {records.map((r) => (
            <div key={r.id} className="veena-card p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#102B50]">{r.student.user.fullName}</p>
                  <p className="text-[11px] text-[#4E607A]">
                    {new Date(r.date).toLocaleDateString()} • Instr: {r.instructor.user.fullName}
                  </p>
                </div>
                <StatusBadge status={r.status} />
              </div>
              {r.correctionNote && (
                <p className="text-[11px] text-[#4E607A] bg-[#F0F5FC] rounded-xl px-2.5 py-1">
                  Note: {r.correctionNote}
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
                Correct Attendance
              </button>
            </div>
          ))}
        </div>
      )}

      <MobileBottomSheet open={markOpen} onClose={() => setMarkOpen(false)} title="Mark Attendance">
        <form onSubmit={handleMark} className="space-y-3">
          <select
            required
            value={markForm.studentId}
            onChange={(e) => {
              const stu = students.find((s) => s.id === e.target.value);
              setMarkForm({
                ...markForm,
                studentId: e.target.value,
                instructorId: stu?.assignedInstructor?.id ?? markForm.instructorId,
              });
            }}
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="">Select Student...</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.user.fullName}
              </option>
            ))}
          </select>
          <select
            required
            value={markForm.instructorId}
            onChange={(e) => setMarkForm({ ...markForm, instructorId: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="">Select Instructor...</option>
            {instructors.map((i) => (
              <option key={i.id} value={i.id}>
                {i.user.fullName}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              required
              value={markForm.date}
              onChange={(e) => setMarkForm({ ...markForm, date: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
            <select
              value={markForm.status}
              onChange={(e) =>
                setMarkForm({ ...markForm, status: e.target.value as AttendanceStatusValue })
              }
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="PRESENT">Present</option>
              <option value="LATE">Late</option>
              <option value="ABSENT">Absent</option>
            </select>
          </div>
          <input
            placeholder="Acknowledgement (optional)"
            value={markForm.acknowledgement}
            onChange={(e) => setMarkForm({ ...markForm, acknowledgement: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Save Attendance
          </button>
        </form>
      </MobileBottomSheet>

      <MobileBottomSheet
        open={correctTarget !== null}
        onClose={() => setCorrectTarget(null)}
        title="Correct Attendance Record"
        subtitle={correctTarget?.student.user.fullName}
      >
        <form onSubmit={handleCorrect} className="space-y-3">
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
          <input
            placeholder="Acknowledgement"
            value={correctForm.acknowledgement}
            onChange={(e) =>
              setCorrectForm({ ...correctForm, acknowledgement: e.target.value })
            }
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <textarea
            required
            minLength={2}
            rows={3}
            placeholder="Correction note (required)..."
            value={correctForm.correctionNote}
            onChange={(e) =>
              setCorrectForm({ ...correctForm, correctionNote: e.target.value })
            }
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Save Correction
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
