"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  MessageSquare,
  Play,
  Search,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface BookingRow {
  id: string;
  bookingCode: string;
  sessionType: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  dailyStatus: string;
  dailyStatusUpdatedAt?: string | null;
  dailyStatusNote?: string | null;
  queuePosition?: number | null;
  student: {
    id: string;
    studentCode: string;
    user: { fullName: string; phone: string; avatarUrl?: string | null };
  };
  vehicle?: { registrationNumber: string; makeModel: string } | null;
  attendance?: { id: string; status: string } | null;
}

interface HQueueWaitingItem {
  id: string;
  bookingCode: string;
  startTime: string;
  endTime: string;
  queuePosition?: number | null;
  isOwnedByInstructor: boolean;
  student: { studentCode: string; user: { fullName: string } };
}

interface HPracticeState {
  capacity: number;
  trackOccupied: boolean;
  currentPractising: {
    id: string;
    bookingCode: string;
    startTime: string;
    student: { studentCode: string; user: { fullName: string } };
  } | null;
  waitingQueue: HQueueWaitingItem[];
}

type ScheduleView = "today" | "upcoming" | "completed" | "h_queue" | "all";

function toLocalDateKey(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function InstructorSchedulePage() {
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
    const dJson = dRes.ok
      ? ((await dRes.json()) as { hPractice?: HPracticeState })
      : {};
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
    setActionSuccess(`Attendance marked ${status} for ${b.student.user.fullName}.`);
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
      if (view === "upcoming" && !["CONFIRMED", "PENDING", "WAITING"].includes(b.status)) return false;
      if (view === "completed" && b.status !== "COMPLETED" && b.dailyStatus !== "COMPLETED") {
        return false;
      }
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light text-[#102B50]">My Daily Schedule & Queue</h1>
        <p className="text-sm text-[#4E607A]">
          Manage assigned sessions, daily status updates, attendance, and H-practice track turns.
        </p>
      </div>

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 text-xs font-semibold text-[#B83B37] flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-4 py-3 text-xs font-semibold text-[#102B50] flex items-center justify-between">
          <span>{actionSuccess}</span>
          <button type="button" onClick={() => setActionSuccess(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* View Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["today", "Today's Schedule"],
            ["upcoming", "Upcoming"],
            ["completed", "Completed"],
            ["h_queue", "H-Practice Queue"],
            ["all", "All Sessions"],
          ] as Array<[ScheduleView, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setView(key)}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
              view === key
                ? "bg-[#1E5BB8] text-white shadow-xs"
                : "veena-btn-secondary text-[#4E607A] hover:text-[#102B50]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Note Drawer */}
      {noteTarget && (
        <form onSubmit={submitNote} className="veena-card p-5 space-y-3 border-[#1E5BB8]/30">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#102B50]">
              Session Note — {noteTarget.student.user.fullName} ({noteTarget.bookingCode})
            </h3>
            <button type="button" onClick={() => setNoteTarget(null)} className="text-xs text-[#4E607A]">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={noteDailyStatus}
              onChange={(e) => setNoteDailyStatus(e.target.value)}
              className="px-3 py-2.5 veena-input text-xs font-semibold"
            >
              <option value="SCHEDULED">SCHEDULED</option>
              <option value="CALLED">CALLED</option>
              <option value="WAITING">WAITING</option>
              <option value="PRACTISING">PRACTISING</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="POSTPONED">POSTPONED</option>
            </select>
            <input
              placeholder="Add training note (e.g. clutch control, reverse alignment)..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              className="sm:col-span-2 px-3 py-2.5 veena-input text-xs"
            />
          </div>
          <button type="submit" className="px-4 py-2.5 veena-btn-primary text-xs font-semibold">
            Save Note
          </button>
        </form>
      )}

      {loading ? (
        <LoadingState label="Loading your schedule..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : view === "h_queue" ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="veena-panel p-5 space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5BB8]">
                H-Practice Track Occupancy
              </span>
              <h2 className="text-lg font-semibold text-[#102B50]">
                {hPractice?.currentPractising
                  ? `Occupied by ${hPractice.currentPractising.student.user.fullName}`
                  : hPractice?.trackOccupied
                    ? "Track Slot Reserved"
                    : "Track Available"}
              </h2>
              <p className="text-xs text-[#4E607A]">
                Single-student track occupancy enforced (Capacity: {hPractice?.capacity ?? 1}).
              </p>
            </div>

            <div className="veena-card p-5 space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9B6B16]">
                Next Waiting Student
              </span>
              {!hPractice || hPractice.waitingQueue.length === 0 ? (
                <p className="text-sm text-[#4E607A]">No students waiting in today&apos;s H-practice queue.</p>
              ) : (
                <>
                  <p className="text-sm font-semibold text-[#102B50]">
                    #{hPractice.waitingQueue[0].queuePosition ?? 1} •{" "}
                    {hPractice.waitingQueue[0].student.user.fullName}
                  </p>
                  <p className="text-xs text-[#4E607A]">
                    Slot {hPractice.waitingQueue[0].startTime}–{hPractice.waitingQueue[0].endTime} • ~45 min ESTIMATE
                  </p>
                  {hPractice.waitingQueue[0].isOwnedByInstructor && !hPractice.trackOccupied && (
                    <button
                      type="button"
                      onClick={() =>
                        patchBooking(
                          hPractice.waitingQueue[0].id,
                          { action: "CALL_NEXT" },
                          "Next student called to H-track."
                        )
                      }
                      className="px-4 py-2 veena-btn-primary text-xs font-semibold"
                    >
                      Call Next Student
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="veena-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#102B50]">
              Today&apos;s H-Practice Waiting List ({hPractice?.waitingQueue.length ?? 0})
            </h3>
            {!hPractice || hPractice.waitingQueue.length === 0 ? (
              <p className="text-xs text-[#4E607A]">Queue is empty.</p>
            ) : (
              <div className="space-y-2.5">
                {hPractice.waitingQueue.map((w, idx) => (
                  <div
                    key={w.id}
                    className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#102B50]">
                        #{w.queuePosition ?? idx + 1} • {w.student.user.fullName} ({w.student.studentCode})
                      </p>
                      <p className="text-[11px] text-[#4E607A]">
                        {w.bookingCode} • {w.startTime}–{w.endTime} •{" "}
                        <span className="font-semibold text-[#9B6B16]">
                          ~{(w.queuePosition ?? idx + 1) * 45} min ESTIMATE
                        </span>
                      </p>
                    </div>
                    {w.isOwnedByInstructor ? (
                      <button
                        type="button"
                        disabled={hPractice.trackOccupied}
                        onClick={() =>
                          patchBooking(w.id, { action: "CALL_NEXT" }, "Student called to H-track.")
                        }
                        className="px-3 py-1.5 veena-btn-primary text-xs font-semibold disabled:opacity-40"
                      >
                        {hPractice.trackOccupied ? "Track Occupied" : "Call Next"}
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#7C8CA3]">Assigned to another instructor</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Filters */}
          <div className="veena-card p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
              <input
                type="search"
                placeholder="Search student name, reg code, booking..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 veena-input text-xs"
              />
            </div>
            {view === "today" && (
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#1E5BB8]" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-3 py-2 veena-input text-xs"
                  aria-label="Schedule date"
                />
              </div>
            )}
            <select
              value={practiceFilter}
              onChange={(e) => setPracticeFilter(e.target.value)}
              className="px-3 py-2 veena-input text-xs"
            >
              <option value="">All Practice Types</option>
              <option value="H_PRACTICE">H-Practice</option>
              <option value="ROAD_PRACTICE">Road Practice</option>
              <option value="BASICS">Basics</option>
              <option value="MOCK_TEST">Mock Test</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 veena-input text-xs"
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

          {filteredBookings.length === 0 ? (
            <EmptyState
              title="No Sessions Scheduled"
              description="No assigned sessions match the selected date or filters."
            />
          ) : (
            <div className="space-y-3">
              {filteredBookings.map((b) => {
                const initials = b.student.user.fullName
                  .split(" ")
                  .map((p) => p[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <div
                    key={b.id}
                    className="veena-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      {b.student.user.avatarUrl ? (
                        <div
                          className="h-11 w-11 rounded-full bg-cover bg-center border border-white shrink-0"
                          style={{ backgroundImage: `url(${b.student.user.avatarUrl})` }}
                        />
                      ) : (
                        <div className="h-11 w-11 rounded-full bg-[#E6F0FD] text-[#102B50] flex items-center justify-center text-sm font-semibold shrink-0">
                          {initials}
                        </div>
                      )}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/instructor/students/${b.student.id}`}
                            className="text-sm font-semibold text-[#102B50] hover:text-[#1E5BB8]"
                          >
                            {b.student.user.fullName}
                          </Link>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F0F5FC] text-[#4E607A]">
                            {b.student.studentCode}
                          </span>
                          <StatusBadge status={b.dailyStatus} />
                          {b.attendance && <StatusBadge status={b.attendance.status} />}
                        </div>
                        <p className="text-xs text-[#4E607A]">
                          {b.sessionType.replace("_", " ")} ({b.bookingCode}) •{" "}
                          {new Date(b.scheduledDate).toLocaleDateString()} • {b.startTime}–{b.endTime}
                          {b.vehicle ? ` • ${b.vehicle.registrationNumber}` : ""}
                        </p>
                        {b.dailyStatusNote && (
                          <p className="text-xs text-[#102B50] bg-[#F0F5FC]/80 px-2.5 py-1 rounded-xl inline-block">
                            Note: {b.dailyStatusNote}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Large Touch-Friendly Controls */}
                    <div className="flex flex-wrap items-center gap-2">
                      {b.status !== "CANCELLED" && b.status !== "COMPLETED" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              patchBooking(b.id, { dailyStatus: "CALLED" }, "Student called.")
                            }
                            className="px-3 py-2 rounded-xl bg-amber-50 text-[#9B6B16] text-xs font-semibold hover:bg-amber-100"
                          >
                            Call
                          </button>
                          {b.sessionType === "H_PRACTICE" && (
                            <button
                              type="button"
                              onClick={() =>
                                patchBooking(b.id, { dailyStatus: "WAITING" }, "Marked waiting.")
                              }
                              className="px-3 py-2 rounded-xl veena-btn-secondary text-xs font-semibold"
                            >
                              Wait
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              patchBooking(b.id, { dailyStatus: "PRACTISING" }, "Practice started.")
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold hover:bg-[#1E5BB8] hover:text-white"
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
                            className="inline-flex items-center gap-1 px-3 py-2 veena-btn-primary text-xs font-semibold"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchBooking(b.id, { dailyStatus: "POSTPONED" }, "Session postponed.")
                            }
                            className="px-3 py-2 rounded-xl bg-red-50 text-[#B83B37] text-xs font-semibold"
                          >
                            Postpone
                          </button>
                        </>
                      )}

                      {!b.attendance && b.status !== "CANCELLED" && (
                        <>
                          <button
                            type="button"
                            onClick={() => markAttendance(b, "PRESENT")}
                            className="px-2.5 py-2 rounded-xl bg-[#E6F0FD]/70 text-[#102B50] text-xs font-semibold"
                            title="Mark Present"
                          >
                            Present
                          </button>
                          <button
                            type="button"
                            onClick={() => markAttendance(b, "ABSENT")}
                            className="px-2.5 py-2 rounded-xl bg-red-50 text-[#B83B37] text-xs font-semibold"
                            title="Mark Absent"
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
                        className="inline-flex items-center gap-1 px-3 py-2 veena-btn-secondary text-xs font-semibold"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-[#1E5BB8]" />
                        Note
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
