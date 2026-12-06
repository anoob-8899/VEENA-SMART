"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Lock,
  Radio,
  RefreshCw,
  UserCheck,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface BookingRow {
  id: string;
  bookingCode: string;
  sessionType: "H_PRACTICE" | "ROAD_PRACTICE" | "BASICS" | "MOCK_TEST";
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  dailyStatus: string;
  dailyStatusUpdatedAt?: string | null;
  dailyStatusNote?: string | null;
  queuePosition?: number | null;
  rescheduledFromDate?: string | null;
  rescheduledFromTime?: string | null;
  cancelledReason?: string | null;
  notes?: string | null;
  instructor: { user: { fullName: string } };
  vehicle?: { id: string; registrationNumber: string; makeModel: string; status: string } | null;
  practiceType?: { name: string; defaultDurationMinutes: number } | null;
}

interface HQueueSlotSummary {
  scheduledDate: string;
  startTime: string;
  endTime: string;
  occupied: boolean;
  waitingCount: number;
}

interface PracticeSessionRow {
  id: string;
  sessionCode: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  status: string;
  practiceType: {
    id: string;
    name: string;
    sessionType: "H_PRACTICE" | "ROAD_PRACTICE" | "BASICS" | "MOCK_TEST";
    defaultDurationMinutes: number;
  } | null;
  instructor: { id: string; user: { fullName: string } };
  vehicle?: { id: string; registrationNumber: string; makeModel: string } | null;
  bookings: Array<{ id: string; status: string }>;
}

const DAILY_STEPS = [
  { key: "SCHEDULED", label: "Scheduled" },
  { key: "CALLED", label: "Called" },
  { key: "WAITING", label: "Waiting" },
  { key: "PRACTISING", label: "Practising" },
  { key: "COMPLETED", label: "Completed" },
];

export function DesktopStudentBookings() {
  const [activeTab, setActiveTab] = useState<"H_PRACTICE" | "ROAD_PRACTICE" | "ALL">("H_PRACTICE");
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [hQueueSummary, setHQueueSummary] = useState<HQueueSlotSummary[]>([]);
  const [practiceSessions, setPracticeSessions] = useState<PracticeSessionRow[]>([]);
  const [studentStatus, setStudentStatus] = useState<string | null>(null);
  const [assignedInstructorName, setAssignedInstructorName] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [form, setForm] = useState({
    sessionType: "H_PRACTICE" as "H_PRACTICE" | "ROAD_PRACTICE" | "BASICS" | "MOCK_TEST",
    scheduledDate: new Date().toISOString().slice(0, 10),
    startTime: "07:00",
    endTime: "07:45",
  });

  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRow | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    scheduledDate: "",
    startTime: "",
    endTime: "",
  });

  async function fetchAll() {
    const [meRes, bookingsRes, sessionsRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/bookings"),
      fetch("/api/practice-sessions"),
    ]);
    let sStatus: string | null = null;
    let instName: string | null = null;
    if (meRes.ok) {
      const meData = (await meRes.json()) as {
        user?: {
          studentProfile?: {
            status?: string;
            assignedInstructor?: { user?: { fullName?: string } } | null;
          } | null;
        } | null;
      };
      sStatus = meData.user?.studentProfile?.status ?? null;
      instName = meData.user?.studentProfile?.assignedInstructor?.user?.fullName ?? null;
    }
    if (!bookingsRes.ok) throw new Error("Failed to load bookings.");
    const bJson = (await bookingsRes.json()) as {
      bookings: BookingRow[];
      hQueueSummary: HQueueSlotSummary[];
    };
    const sJson = sessionsRes.ok
      ? ((await sessionsRes.json()) as { practiceSessions: PracticeSessionRow[] })
      : { practiceSessions: [] };
    return { sStatus, instName, bJson, sJson };
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAll();
      setStudentStatus(res.sStatus);
      setAssignedInstructorName(res.instName);
      setBookings(res.bJson.bookings);
      setHQueueSummary(res.bJson.hQueueSummary ?? []);
      setPracticeSessions(res.sJson.practiceSessions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((res) => {
        if (cancelled) return;
        setStudentStatus(res.sStatus);
        setAssignedInstructorName(res.instName);
        setBookings(res.bJson.bookings);
        setHQueueSummary(res.bJson.hQueueSummary ?? []);
        setPracticeSessions(res.sJson.practiceSessions ?? []);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function switchTab(tab: "H_PRACTICE" | "ROAD_PRACTICE" | "ALL") {
    setActiveTab(tab);
    setMessage(null);
    if (tab === "H_PRACTICE") {
      setForm((prev) => ({ ...prev, sessionType: "H_PRACTICE", startTime: "07:00", endTime: "07:45" }));
    } else if (tab === "ROAD_PRACTICE") {
      setForm((prev) => ({ ...prev, sessionType: "ROAD_PRACTICE", startTime: "09:00", endTime: "10:00" }));
    }
  }

  async function submitBooking(payload: {
    sessionType: "H_PRACTICE" | "ROAD_PRACTICE" | "BASICS" | "MOCK_TEST";
    scheduledDate: string;
    startTime: string;
    endTime: string;
    practiceSessionId?: string;
    instructorId?: string;
    vehicleId?: string | null;
  }) {
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string; booking?: BookingRow };
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Booking could not be created." });
        return;
      }
      setMessage({
        type: "ok",
        text:
          data.booking?.status === "WAITING"
            ? `H-practice track is currently occupied. You have been placed in the waiting queue at #${data.booking.queuePosition}.`
            : `Booking ${data.booking?.bookingCode} confirmed!`,
      });
      await load();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    await submitBooking(form);
  }

  async function cancelBooking(id: string) {
    setMessage(null);
    const res = await fetch(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CANCELLED", cancelledReason: "Cancelled by student" }),
    });
    if (res.ok) {
      setMessage({ type: "ok", text: "Booking cancelled. Any waiting queue has been updated." });
      await load();
    } else {
      const data = (await res.json()) as { error?: string };
      setMessage({ type: "err", text: data.error ?? "Unable to cancel booking." });
    }
  }

  function openReschedule(b: BookingRow) {
    setRescheduleTarget(b);
    setRescheduleForm({
      scheduledDate: b.scheduledDate.slice(0, 10),
      startTime: b.startTime,
      endTime: b.endTime,
    });
  }

  async function handleReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/bookings/${rescheduleTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RESCHEDULE",
          ...rescheduleForm,
        }),
      });
      const json = (await res.json()) as { error?: string; booking?: BookingRow };
      if (!res.ok) {
        setMessage({ type: "err", text: json.error ?? "Unable to reschedule booking." });
        return;
      }
      setRescheduleTarget(null);
      setMessage({
        type: "ok",
        text:
          json.booking?.status === "WAITING"
            ? `Rescheduled to ${rescheduleForm.scheduledDate} ${rescheduleForm.startTime}. Track is occupied, so you are #${json.booking.queuePosition} in queue.`
            : `Session ${rescheduleTarget.bookingCode} rescheduled to ${rescheduleForm.scheduledDate} at ${rescheduleForm.startTime}.`,
      });
      await load();
    } finally {
      setSubmitting(false);
    }
  }

  const isApproved = studentStatus ? ["APPROVED", "ACTIVE", "COMPLETED"].includes(studentStatus) : true;

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayBookings = bookings.filter(
    (b) => b.scheduledDate.slice(0, 10) === todayIso && b.status !== "CANCELLED"
  );

  const filteredBookings = bookings.filter((b) => {
    if (activeTab === "H_PRACTICE") return b.sessionType === "H_PRACTICE";
    if (activeTab === "ROAD_PRACTICE") return b.sessionType === "ROAD_PRACTICE";
    return true;
  });

  const availableSessions = practiceSessions.filter((ps) => {
    if (!ps.practiceType) return false;
    if (activeTab === "H_PRACTICE") return ps.practiceType.sessionType === "H_PRACTICE";
    if (activeTab === "ROAD_PRACTICE") return ps.practiceType.sessionType === "ROAD_PRACTICE";
    return true;
  });

  const activeHWaiting = bookings.filter(
    (b) => b.sessionType === "H_PRACTICE" && b.status === "WAITING"
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Practice Sessions &amp; H-Track Queue</h1>
          <p className="text-sm text-[#4E607A]">
            Book H-practice track slots (single-student occupancy with ordered queue) or separate road-practice sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 px-4 py-2 veena-btn-secondary text-xs font-semibold self-start"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#1E5BB8]" />
          Refresh Status
        </button>
      </div>

      {/* Daily Session Status Panel */}
      {isApproved && (
        <div className="veena-panel p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-[#1E5BB8]" />
              <h2 className="text-sm font-semibold text-[#102B50]">
                Daily Session Updates ({new Date().toLocaleDateString("en-IN")})
              </h2>
            </div>
            <span className="text-[11px] text-[#4E607A]">
              Live updates from your instructor &amp; school office
            </span>
          </div>

          {todayBookings.length === 0 ? (
            <p className="text-xs text-[#4E607A]">
              You have no active sessions scheduled for today. Request an H-practice or Road-practice slot below.
            </p>
          ) : (
            <div className="space-y-3">
              {todayBookings.map((tb) => {
                const isPostponed = tb.dailyStatus === "POSTPONED";
                const currentIdx = DAILY_STEPS.findIndex((s) => s.key === tb.dailyStatus);
                return (
                  <div
                    key={tb.id}
                    className="rounded-2xl bg-white/70 border border-white/90 p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-[#1E5BB8]">{tb.bookingCode}</span>
                          <span className="text-sm font-semibold text-[#102B50]">
                            {tb.sessionType.replace("_", " ")}
                          </span>
                          <span className="text-xs text-[#4E607A]">
                            {tb.startTime} - {tb.endTime}
                          </span>
                        </div>
                        <p className="text-xs text-[#4E607A] mt-0.5">
                          Instructor: {tb.instructor.user.fullName}
                          {tb.vehicle ? ` • Vehicle: ${tb.vehicle.registrationNumber}` : ""}
                        </p>
                      </div>
                      <StatusBadge status={tb.dailyStatus} />
                    </div>

                    {!isPostponed ? (
                      <div className="grid grid-cols-5 gap-1.5 pt-1">
                        {DAILY_STEPS.map((step, idx) => {
                          const reached = currentIdx >= idx;
                          return (
                            <div key={step.key} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  reached ? "bg-[#1E5BB8]" : "bg-[#102B50]/10"
                                }`}
                              />
                              <p
                                className={`text-[10px] text-center font-medium ${
                                  reached ? "text-[#102B50]" : "text-[#7C8CA3]"
                                }`}
                              >
                                {step.label}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-red-50/80 border border-red-200/70 px-3 py-2 text-xs text-[#B83B37]">
                        This session was postponed by your instructor or office.
                        {tb.dailyStatusNote ? ` Note: ${tb.dailyStatusNote}` : ""}
                      </div>
                    )}

                    {tb.dailyStatusNote && !isPostponed && (
                      <p className="text-xs text-[#102B50] bg-[#E6F0FD]/45 rounded-xl px-3 py-1.5">
                        Instructor note: {tb.dailyStatusNote}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mode Tabs: H-Practice vs Road Practice vs All */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => switchTab("H_PRACTICE")}
          className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
            activeTab === "H_PRACTICE"
              ? "bg-[#1E5BB8] text-white shadow-sm"
              : "bg-white/70 text-[#102B50] border border-white/80 hover:bg-white"
          }`}
        >
          H-Practice Track &amp; Queue
        </button>
        <button
          type="button"
          onClick={() => switchTab("ROAD_PRACTICE")}
          className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
            activeTab === "ROAD_PRACTICE"
              ? "bg-[#1E5BB8] text-white shadow-sm"
              : "bg-white/70 text-[#102B50] border border-white/80 hover:bg-white"
          }`}
        >
          Road Practice Booking
        </button>
        <button
          type="button"
          onClick={() => switchTab("ALL")}
          className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
            activeTab === "ALL"
              ? "bg-[#1E5BB8] text-white shadow-sm"
              : "bg-white/70 text-[#102B50] border border-white/80 hover:bg-white"
          }`}
        >
          All Sessions ({bookings.length})
        </button>
      </div>

      {/* Pending / Restricted Notice */}
      {!isApproved ? (
        <div className="veena-panel p-6 border border-amber-200/80 bg-amber-50/75 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-amber-100 text-[#C48A20] flex items-center justify-center shrink-0">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#102B50]">
                Booking Access Locked — Office Approval Required
              </h2>
              <p className="text-xs text-[#4E607A]">
                Current account status: <span className="font-semibold text-[#102B50]">{studentStatus}</span>
              </p>
            </div>
          </div>
          <p className="text-xs text-[#4E607A] leading-relaxed">
            Your registration is awaiting verification by the Veena Driving School office administrator.
            Once approved, session booking and queue access will unlock automatically.
          </p>
          <Link
            href="/student"
            className="inline-flex items-center px-4 py-2 veena-btn-secondary text-xs font-semibold"
          >
            Return to Student Dashboard
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {/* H-Practice Active Queue Banner */}
          {activeTab === "H_PRACTICE" && activeHWaiting.length > 0 && (
            <div className="rounded-2xl border border-amber-200/90 bg-amber-50/85 p-4 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-semibold text-[#9B6B16]">
                  Your Active H-Practice Queue Position
                </h3>
                <span className="text-[11px] font-medium text-[#9B6B16]">
                  Single-student H-track rule active
                </span>
              </div>
              {activeHWaiting.map((w) => {
                const dur = w.practiceType?.defaultDurationMinutes ?? 45;
                const estMins = (w.queuePosition ?? 1) * dur;
                return (
                  <div key={w.id} className="text-xs text-[#102B50] flex flex-wrap items-center gap-3">
                    <span className="font-semibold text-[#9B6B16]">
                      Queue #{w.queuePosition} ({w.bookingCode})
                    </span>
                    <span>
                      {new Date(w.scheduledDate).toLocaleDateString("en-IN")} • {w.startTime} - {w.endTime}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#9B6B16]">
                      <Clock className="h-3.5 w-3.5" />
                      Estimated Wait: ~{estMins} mins (Estimate)
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Available Scheduled Practice Sessions */}
          {availableSessions.length > 0 && (
            <div className="veena-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#102B50]">
                  Available Scheduled{" "}
                  {activeTab === "H_PRACTICE"
                    ? "H-Practice"
                    : activeTab === "ROAD_PRACTICE"
                      ? "Road Practice"
                      : "Practice"}{" "}
                  Sessions
                </h2>
                <span className="text-[11px] text-[#4E607A]">Click to request an open slot</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {availableSessions.map((ps) => {
                  const activeCount = ps.bookings.filter((b) =>
                    ["CONFIRMED", "PENDING"].includes(b.status)
                  ).length;
                  const waitCount = ps.bookings.filter((b) => b.status === "WAITING").length;
                  const practiceType = ps.practiceType!;
                  const isH = practiceType.sessionType === "H_PRACTICE";
                  const isFull = activeCount >= ps.capacity;

                  return (
                    <div
                      key={ps.id}
                      className="rounded-2xl bg-white/70 border border-white/85 p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#1E5BB8]">
                            {ps.sessionCode} • {practiceType.name}
                          </span>
                          <span className="text-[11px] font-semibold text-[#4E607A]">
                            {isFull
                              ? isH
                                ? `Track Occupied (${waitCount} waiting)`
                                : "Slot Full"
                              : `${ps.capacity - activeCount} slot(s) open`}
                          </span>
                        </div>
                        <p className="text-xs text-[#102B50] font-medium mt-1">
                          {new Date(ps.scheduledDate).toLocaleDateString("en-IN")} • {ps.startTime} - {ps.endTime}
                        </p>
                        <p className="text-xs text-[#4E607A] mt-0.5">
                          Instructor: {ps.instructor.user.fullName}
                          {ps.vehicle ? ` • Vehicle: ${ps.vehicle.registrationNumber}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={submitting || (!isH && isFull)}
                        onClick={() =>
                          submitBooking({
                            sessionType: practiceType.sessionType,
                            scheduledDate: ps.scheduledDate.slice(0, 10),
                            startTime: ps.startTime,
                            endTime: ps.endTime,
                            practiceSessionId: ps.id,
                            instructorId: ps.instructor.id,
                            vehicleId: ps.vehicle?.id ?? null,
                          })
                        }
                        className="w-full py-2 veena-btn-primary text-xs font-semibold disabled:opacity-50"
                      >
                        {isH && isFull ? "Join H-Practice Queue" : "Request This Session"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live H-Practice Slot Occupancy Summary */}
          {activeTab === "H_PRACTICE" && hQueueSummary.length > 0 && (
            <div className="veena-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#102B50]">
                Live H-Practice Track Occupancy &amp; Queue Status
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {hQueueSummary.map((slot) => (
                  <div
                    key={`${slot.scheduledDate}_${slot.startTime}`}
                    className="rounded-xl bg-white/65 border border-white/85 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#102B50]">
                        {new Date(slot.scheduledDate).toLocaleDateString("en-IN")} • {slot.startTime}-{slot.endTime}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          slot.occupied
                            ? "bg-amber-100 text-[#9B6B16]"
                            : "bg-[#E6F0FD] text-[#102B50]"
                        }`}
                      >
                        {slot.occupied ? "Occupied" : "Open"}
                      </span>
                    </div>
                    <p className="text-[#4E607A]">
                      Waiting in queue: <span className="font-semibold text-[#102B50]">{slot.waitingCount}</span>
                      {slot.occupied && slot.waitingCount > 0
                        ? ` (~${(slot.waitingCount + 1) * 45} mins est. for new joiner)`
                        : ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Request Custom Slot Form */}
          <form onSubmit={handleBook} className="veena-card p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-semibold text-[#102B50]">
                Request a{" "}
                {activeTab === "H_PRACTICE"
                  ? "H-Practice Track"
                  : activeTab === "ROAD_PRACTICE"
                    ? "Road Practice"
                    : "Practice"}{" "}
                Session
              </h2>
              {assignedInstructorName && (
                <span className="text-xs text-[#4E607A]">
                  Assigned Instructor:{" "}
                  <span className="font-semibold text-[#102B50]">{assignedInstructorName}</span>
                </span>
              )}
            </div>

            {message && (
              <div
                className={`rounded-xl px-4 py-2.5 text-xs font-semibold border ${
                  message.type === "ok"
                    ? "bg-[#E6F0FD]/80 border-[#1E5BB8]/25 text-[#102B50]"
                    : "bg-red-50/85 border-red-200/80 text-[#B83B37]"
                }`}
              >
                {message.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <select
                value={form.sessionType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sessionType: e.target.value as
                      | "H_PRACTICE"
                      | "ROAD_PRACTICE"
                      | "BASICS"
                      | "MOCK_TEST",
                  })
                }
                className="px-3 py-2 veena-input text-sm"
              >
                <option value="H_PRACTICE">H-Practice Track</option>
                <option value="ROAD_PRACTICE">Road Practice</option>
                <option value="BASICS">Basics</option>
                <option value="MOCK_TEST">Mock RTO Test</option>
              </select>
              <input
                type="date"
                required
                value={form.scheduledDate}
                onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
                className="px-3 py-2 veena-input text-sm"
              />
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="px-3 py-2 veena-input text-sm"
              />
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="px-3 py-2 veena-input text-sm"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 veena-btn-primary text-xs font-semibold disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Request Slot"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bookings List */}
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          title="No Sessions in This Category"
          description="Request a training slot above to get started."
        />
      ) : (
        <div className="space-y-3">
          {filteredBookings.map((b) => {
            const durationMins = b.practiceType?.defaultDurationMinutes ?? 45;
            const estWaitMins = b.queuePosition ? b.queuePosition * durationMins : null;

            return (
              <div
                key={b.id}
                className="veena-card veena-card-hover p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[#1E5BB8]">{b.bookingCode}</span>
                    <span className="text-sm font-semibold text-[#102B50]">
                      {b.sessionType.replace("_", " ")}
                    </span>
                    {b.rescheduledFromDate && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-semibold text-[#9B6B16]">
                        Rescheduled
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4E607A]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      {new Date(b.scheduledDate).toLocaleDateString("en-IN")} • {b.startTime} - {b.endTime}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      {b.instructor.user.fullName}
                    </span>
                    {b.vehicle && (
                      <span className="inline-flex items-center gap-1">
                        <Car className="h-3.5 w-3.5 text-[#1E5BB8]" />
                        {b.vehicle.registrationNumber} ({b.vehicle.makeModel})
                      </span>
                    )}
                  </div>
                  {b.queuePosition && (
                    <p className="text-xs font-semibold text-[#9B6B16] inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      H-Practice Queue Position: #{b.queuePosition} • Est. Wait: ~{estWaitMins} mins (Estimate)
                    </p>
                  )}
                  {b.status === "COMPLETED" && (
                    <p className="text-xs text-[#102B50] inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Session completed
                    </p>
                  )}
                  {b.cancelledReason && b.status === "CANCELLED" && (
                    <p className="text-xs text-[#B83B37]">Reason: {b.cancelledReason}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <StatusBadge status={b.status} />
                  {b.status !== "CANCELLED" && b.status !== "COMPLETED" && (
                    <StatusBadge status={b.dailyStatus} />
                  )}
                  {["PENDING", "CONFIRMED", "WAITING"].includes(b.status) && (
                    <>
                      <button
                        type="button"
                        onClick={() => openReschedule(b)}
                        className="px-3 py-1.5 veena-btn-secondary text-xs font-semibold"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => cancelBooking(b.id)}
                        className="px-3 py-1.5 rounded-xl border border-red-200/80 bg-white/75 text-xs font-semibold text-[#C84B47] hover:bg-red-50 transition"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleReschedule}
            className="veena-panel p-6 w-full max-w-md space-y-4 bg-white/95"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#102B50]">
                Reschedule {rescheduleTarget.bookingCode}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1 rounded-lg hover:bg-black/5"
              >
                <X className="h-4 w-4 text-[#4E607A]" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">New Date</label>
                <input
                  type="date"
                  required
                  value={rescheduleForm.scheduledDate}
                  onChange={(e) =>
                    setRescheduleForm({ ...rescheduleForm, scheduledDate: e.target.value })
                  }
                  className="w-full px-3 py-2 veena-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1">Start Time</label>
                  <input
                    type="time"
                    required
                    value={rescheduleForm.startTime}
                    onChange={(e) =>
                      setRescheduleForm({ ...rescheduleForm, startTime: e.target.value })
                    }
                    className="w-full px-3 py-2 veena-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102B50] mb-1">End Time</label>
                  <input
                    type="time"
                    required
                    value={rescheduleForm.endTime}
                    onChange={(e) =>
                      setRescheduleForm({ ...rescheduleForm, endTime: e.target.value })
                    }
                    className="w-full px-3 py-2 veena-input"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 veena-btn-secondary text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 veena-btn-primary text-xs font-semibold disabled:opacity-60"
              >
                {submitting ? "Updating..." : "Confirm Reschedule"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
