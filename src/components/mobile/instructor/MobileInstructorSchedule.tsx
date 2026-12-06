"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, MessageSquare, Play, Search, SlidersHorizontal } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobilePageHeader,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";
import { toLocalDateKey } from "@/lib/portal/format";

interface BookingRow {
  id: string;
  bookingCode: string;
  sessionType: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  dailyStatus: string;
  dailyStatusNote?: string | null;
  student: {
    id: string;
    studentCode: string;
    user: { fullName: string; phone: string };
  };
  vehicle?: { registrationNumber: string } | null;
  attendance?: { id: string; status: string } | null;
}

interface HPracticeState {
  capacity: number;
  trackOccupied: boolean;
  currentPractising: {
    id: string;
    bookingCode: string;
    student: { user: { fullName: string } };
  } | null;
  waitingQueue: Array<{
    id: string;
    bookingCode: string;
    startTime: string;
    endTime: string;
    queuePosition?: number | null;
    isOwnedByInstructor: boolean;
    student: { studentCode: string; user: { fullName: string } };
  }>;
}

type ScheduleView = "today" | "upcoming" | "completed" | "h_queue" | "all";

export function MobileInstructorSchedule() {
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [hPractice, setHPractice] = useState<HPracticeState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const todayIso = toLocalDateKey(new Date());
  const [view, setView] = useState<ScheduleView>("today");
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [search, setSearch] = useState("");
  const [practiceFilter, setPracticeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [noteTarget, setNoteTarget] = useState<BookingRow | null>(null);
  const [noteDailyStatus, setNoteDailyStatus] = useState("SCHEDULED");
  const [noteText, setNoteText] = useState("");

  const fetchSchedule = useCallback(async () => {
    const [bRes, dRes] = await Promise.all([
      fetch("/api/bookings"),
      fetch("/api/instructor/dashboard"),
    ]);
    if (!bRes.ok) throw new Error("Failed to load schedule.");
    const bJson = (await bRes.json()) as { bookings: BookingRow[] };
    const dJson = dRes.ok ? ((await dRes.json()) as { hPractice?: HPracticeState }) : {};
    return { bookings: bJson.bookings, hPractice: dJson.hPractice ?? null };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSchedule();
      setBookings(res.bookings);
      setHPractice(res.hPractice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchSchedule]);

  useEffect(() => {
    let active = true;
    fetchSchedule()
      .then((res) => {
        if (active) {
          setBookings(res.bookings);
          setHPractice(res.hPractice);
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
  }, [fetchSchedule]);

  async function patchBooking(id: string, payload: Record<string, unknown>, msg: string) {
    setActionError(null);
    setActionSuccess(null);
    const res = await fetch(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(errJson.error ?? "Unable to update session.");
      return false;
    }
    setActionSuccess(msg);
    await load();
    return true;
  }

  async function markAttendance(b: BookingRow, status: "PRESENT" | "ABSENT") {
    setActionError(null);
    setActionSuccess(null);
    const res = await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingId: b.id,
        studentId: b.student.id,
        date: toLocalDateKey(b.scheduledDate),
        status,
      }),
    });
    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(errJson.error ?? "Unable to mark attendance.");
      return;
    }
    setActionSuccess(`Marked ${status} for ${b.student.user.fullName}.`);
    await load();
  }

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTarget) return;
    const ok = await patchBooking(
      noteTarget.id,
      { dailyStatus: noteDailyStatus, dailyStatusNote: noteText || null },
      "Session status & note saved."
    );
    if (ok) setNoteTarget(null);
  }

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const bDate = toLocalDateKey(b.scheduledDate);
      if (view === "today" && bDate !== selectedDate) return false;
      if (view === "upcoming" && !["CONFIRMED", "PENDING", "WAITING"].includes(b.status))
        return false;
      if (view === "completed" && b.status !== "COMPLETED" && b.dailyStatus !== "COMPLETED")
        return false;
      if (practiceFilter && b.sessionType !== practiceFilter) return false;
      if (statusFilter && b.dailyStatus !== statusFilter) return false;
      if (q) {
        const hit =
          b.student.user.fullName.toLowerCase().includes(q) ||
          b.student.studentCode.toLowerCase().includes(q) ||
          b.bookingCode.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [bookings, view, selectedDate, practiceFilter, statusFilter, search]);

  return (
    <div className="space-y-4" data-testid="mobile-instructor-schedule">
      <MobilePageHeader
        title="Schedule & H-Queue"
        subtitle="Manage live session statuses, attendance, and notes."
        action={
          <div className="flex items-center gap-2 w-full">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
              <input
                type="search"
                placeholder="Search student or code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 veena-input text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="min-h-[38px] px-3 veena-btn-secondary text-xs font-semibold inline-flex items-center gap-1"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#1E5BB8]" />
              Filters
            </button>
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

      <MobilePillTabs
        value={view}
        onChange={setView}
        items={[
          { key: "today", label: "Today" },
          { key: "upcoming", label: "Upcoming" },
          { key: "h_queue", label: "H-Queue" },
          { key: "completed", label: "Completed" },
          { key: "all", label: "All" },
        ]}
      />

      {loading ? (
        <LoadingState label="Loading schedule..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : view === "h_queue" ? (
        <div className="space-y-3">
          <div className="veena-panel p-4 space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5BB8]">
              H-Track Status
            </span>
            <h2 className="text-base font-semibold text-[#102B50]">
              {hPractice?.currentPractising
                ? `Occupied: ${hPractice.currentPractising.student.user.fullName}`
                : hPractice?.trackOccupied
                  ? "Slot Reserved"
                  : "Track Available"}
            </h2>
            <p className="text-xs text-[#4E607A]">Capacity: {hPractice?.capacity ?? 1}</p>
          </div>

          {!hPractice || hPractice.waitingQueue.length === 0 ? (
            <EmptyState title="Queue Empty" description="No students waiting in today's H-queue." />
          ) : (
            hPractice.waitingQueue.map((w, idx) => (
              <div key={w.id} className="veena-card p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#102B50]">
                      #{w.queuePosition ?? idx + 1} • {w.student.user.fullName}
                    </p>
                    <p className="text-[11px] text-[#4E607A]">
                      {w.bookingCode} • {w.startTime}–{w.endTime}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#9B6B16]">
                    ~{(w.queuePosition ?? idx + 1) * 45}m
                  </span>
                </div>
                {w.isOwnedByInstructor ? (
                  <button
                    type="button"
                    disabled={hPractice.trackOccupied}
                    onClick={() =>
                      patchBooking(w.id, { action: "CALL_NEXT" }, "Student called to H-track.")
                    }
                    className="w-full min-h-[40px] veena-btn-primary text-xs font-semibold disabled:opacity-40"
                  >
                    {hPractice.trackOccupied ? "Track Occupied" : "Call Next Student"}
                  </button>
                ) : (
                  <p className="text-[11px] text-[#7C8CA3]">Assigned to another instructor</p>
                )}
              </div>
            ))
          )}
        </div>
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          title="No Sessions Scheduled"
          description="No assigned sessions match the selected filters."
        />
      ) : (
        <div className="space-y-3">
          {filteredBookings.map((b) => (
            <div key={b.id} className="veena-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/instructor/students/${b.student.id}`}
                    className="text-sm font-semibold text-[#102B50] truncate block"
                  >
                    {b.student.user.fullName}
                  </Link>
                  <p className="text-[11px] text-[#4E607A]">
                    {b.sessionType.replace("_", " ")} ({b.bookingCode}) • {b.startTime}–{b.endTime}
                    {b.vehicle ? ` • ${b.vehicle.registrationNumber}` : ""}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <StatusBadge status={b.dailyStatus} />
                  {b.attendance && <StatusBadge status={b.attendance.status} />}
                </div>
              </div>

              {b.dailyStatusNote && (
                <p className="text-xs text-[#102B50] bg-[#F0F5FC] px-3 py-1.5 rounded-xl">
                  Note: {b.dailyStatusNote}
                </p>
              )}

              {b.status !== "CANCELLED" && b.status !== "COMPLETED" && (
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => patchBooking(b.id, { dailyStatus: "CALLED" }, "Student called.")}
                    className="min-h-[38px] rounded-xl bg-amber-50 text-[#9B6B16] text-xs font-semibold"
                  >
                    Call
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchBooking(b.id, { dailyStatus: "PRACTISING" }, "Practice started.")
                    }
                    className="min-h-[38px] rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Start
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchBooking(
                        b.id,
                        { status: "COMPLETED", dailyStatus: "COMPLETED" },
                        "Session completed."
                      )
                    }
                    className="min-h-[38px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Done
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1 border-t border-[#102B50]/[0.06]">
                {b.status !== "CANCELLED" && b.status !== "COMPLETED" && b.sessionType === "H_PRACTICE" && (
                  <button
                    type="button"
                    onClick={() => patchBooking(b.id, { dailyStatus: "WAITING" }, "Marked waiting.")}
                    className="px-2.5 py-1.5 rounded-xl veena-btn-secondary text-[11px] font-semibold"
                  >
                    Wait
                  </button>
                )}
                {!b.attendance && b.status !== "CANCELLED" && (
                  <>
                    <button
                      type="button"
                      onClick={() => markAttendance(b, "PRESENT")}
                      className="px-2.5 py-1.5 rounded-xl bg-[#E6F0FD]/80 text-[#102B50] text-[11px] font-semibold"
                    >
                      Present
                    </button>
                    <button
                      type="button"
                      onClick={() => markAttendance(b, "ABSENT")}
                      className="px-2.5 py-1.5 rounded-xl bg-red-50 text-[#B83B37] text-[11px] font-semibold"
                    >
                      Absent
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setNoteTarget(b);
                    setNoteDailyStatus(b.dailyStatus);
                    setNoteText(b.dailyStatusNote ?? "");
                  }}
                  className="ml-auto px-3 py-1.5 veena-btn-secondary text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-[#1E5BB8]" />
                  Status &amp; Note
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filter Bottom Sheet */}
      <MobileBottomSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter Schedule"
      >
        <div className="space-y-3">
          {view === "today" && (
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Date</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full px-3 py-2.5 veena-input text-sm"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Practice Type</label>
            <select
              value={practiceFilter}
              onChange={(e) => setPracticeFilter(e.target.value)}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="">All Practice Types</option>
              <option value="H_PRACTICE">H-Practice</option>
              <option value="ROAD_PRACTICE">Road Practice</option>
              <option value="BASICS">Basics</option>
              <option value="MOCK_TEST">Mock Test</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Daily Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="">All Daily Statuses</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="CALLED">Called</option>
              <option value="WAITING">Waiting</option>
              <option value="PRACTISING">Practising</option>
              <option value="COMPLETED">Completed</option>
              <option value="POSTPONED">Postponed</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen(false)}
            className="w-full min-h-[42px] veena-btn-primary text-xs font-semibold"
          >
            Apply Filters
          </button>
        </div>
      </MobileBottomSheet>

      {/* Session Status & Note Sheet */}
      <MobileBottomSheet
        open={noteTarget !== null}
        onClose={() => setNoteTarget(null)}
        title={`Session Update — ${noteTarget?.bookingCode ?? ""}`}
        subtitle={noteTarget?.student.user.fullName}
      >
        <form onSubmit={submitNote} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Daily Status</label>
            <select
              value={noteDailyStatus}
              onChange={(e) => setNoteDailyStatus(e.target.value)}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="SCHEDULED">SCHEDULED</option>
              <option value="CALLED">CALLED</option>
              <option value="WAITING">WAITING</option>
              <option value="PRACTISING">PRACTISING</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="POSTPONED">POSTPONED</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Instructor Note
            </label>
            <textarea
              rows={3}
              placeholder="Clutch control, H-track alignment..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Save Status &amp; Note
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
