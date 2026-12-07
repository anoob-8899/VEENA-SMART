"use client";

import { useCallback, useEffect, useState } from "react";
import { Calendar, Car, Clock, Lock, Plus, Radio, RefreshCw, UserCheck } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobilePageHeader,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";

interface BookingRow {
  id: string;
  bookingCode: string;
  sessionType: "H_PRACTICE" | "ROAD_PRACTICE" | "BASICS" | "MOCK_TEST";
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  dailyStatus: string;
  dailyStatusNote?: string | null;
  queuePosition?: number | null;
  rescheduledFromDate?: string | null;
  cancelledReason?: string | null;
  instructor: { user: { fullName: string } };
  vehicle?: { id: string; registrationNumber: string; makeModel: string; status: string } | null;
  practiceType?: { name: string; defaultDurationMinutes: number } | null;
}

interface PracticeSessionRow {
  id: string;
  sessionCode: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  practiceType: {
    name: string;
    sessionType: "H_PRACTICE" | "ROAD_PRACTICE" | "BASICS" | "MOCK_TEST";
  } | null;
  instructor: { id: string; user: { fullName: string } };
  vehicle?: { id: string; registrationNumber: string } | null;
  bookings: Array<{ id: string; status: string }>;
}

const DAILY_STEPS = [
  { key: "SCHEDULED", label: "Sched" },
  { key: "CALLED", label: "Called" },
  { key: "WAITING", label: "Wait" },
  { key: "PRACTISING", label: "Active" },
  { key: "COMPLETED", label: "Done" },
];

export function MobileStudentBookings() {
  const [activeTab, setActiveTab] = useState<"H_PRACTICE" | "ROAD_PRACTICE" | "ALL">("H_PRACTICE");
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [practiceSessions, setPracticeSessions] = useState<PracticeSessionRow[]>([]);
  const [studentStatus, setStudentStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [bookSheetOpen, setBookSheetOpen] = useState(false);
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

  const fetchAll = useCallback(async () => {
    const [meRes, bookingsRes, sessionsRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/bookings"),
      fetch("/api/practice-sessions"),
    ]);
    let sStatus: string | null = null;
    if (meRes.ok) {
      const meData = (await meRes.json()) as {
        user?: { studentProfile?: { status?: string } | null } | null;
      };
      sStatus = meData.user?.studentProfile?.status ?? null;
    }
    if (!bookingsRes.ok) throw new Error("Failed to load bookings.");
    const bJson = (await bookingsRes.json()) as { bookings: BookingRow[] };
    const sJson = sessionsRes.ok
      ? ((await sessionsRes.json()) as { practiceSessions: PracticeSessionRow[] })
      : { practiceSessions: [] };
    return { sStatus, bookings: bJson.bookings, practiceSessions: sJson.practiceSessions ?? [] };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAll();
      setStudentStatus(res.sStatus);
      setBookings(res.bookings);
      setPracticeSessions(res.practiceSessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((res) => {
        if (cancelled) return;
        setStudentStatus(res.sStatus);
        setBookings(res.bookings);
        setPracticeSessions(res.practiceSessions);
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
  }, [fetchAll]);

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
      setBookSheetOpen(false);
      setMessage({
        type: "ok",
        text:
          data.booking?.status === "WAITING"
            ? `Placed in H-practice queue at #${data.booking.queuePosition}.`
            : `Booking ${data.booking?.bookingCode} confirmed!`,
      });
      await load();
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelBooking(id: string) {
    setMessage(null);
    const res = await fetch(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CANCELLED", cancelledReason: "Cancelled by student" }),
    });
    if (res.ok) {
      setMessage({ type: "ok", text: "Booking cancelled." });
      await load();
    } else {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setMessage({ type: "err", text: data.error ?? "Unable to cancel booking." });
    }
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
        body: JSON.stringify({ action: "RESCHEDULE", ...rescheduleForm }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; booking?: BookingRow };
      if (!res.ok) {
        setMessage({ type: "err", text: json.error ?? "Unable to reschedule booking." });
        return;
      }
      setRescheduleTarget(null);
      setMessage({
        type: "ok",
        text:
          json.booking?.status === "WAITING"
            ? `Rescheduled — queue position #${json.booking.queuePosition}.`
            : `Session ${rescheduleTarget.bookingCode} rescheduled.`,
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

  return (
    <div className="space-y-4" data-testid="mobile-student-bookings">
      <MobilePageHeader
        title="Practice Sessions"
        subtitle="Book H-track queue slots or road practice."
        action={
          <div className="flex items-center gap-2 w-full">
            {isApproved && (
              <button
                type="button"
                onClick={() => setBookSheetOpen(true)}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 veena-btn-primary text-xs font-semibold"
              >
                <Plus className="h-4 w-4" />
                Book Session
              </button>
            )}
            <button
              type="button"
              onClick={load}
              aria-label="Refresh sessions"
              className="min-h-[42px] px-3.5 py-2 veena-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#1E5BB8]" />
              Refresh
            </button>
          </div>
        }
      />

      {message && (
        <div
          className={`rounded-2xl px-3.5 py-2.5 text-xs font-semibold border ${
            message.type === "ok"
              ? "bg-[#E6F0FD]/85 border-[#1E5BB8]/25 text-[#102B50]"
              : "bg-red-50/90 border-red-200 text-[#B83B37]"
          }`}
        >
          {message.text}
        </div>
      )}

      {!isApproved && (
        <div className="veena-panel p-4 border border-amber-200/80 bg-amber-50/80 text-xs flex items-start gap-2.5">
          <Lock className="h-4 w-4 text-[#C48A20] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#102B50]">Booking Locked ({studentStatus})</p>
            <p className="text-[#4E607A] mt-0.5">
              Waiting for school office verification before booking opens.
            </p>
          </div>
        </div>
      )}

      {isApproved && todayBookings.length > 0 && (
        <div className="veena-panel p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-[#1E5BB8]" />
            <span className="text-xs font-semibold text-[#102B50]">Today&apos;s Live Progress</span>
          </div>
          {todayBookings.map((tb) => {
            const currentIdx = DAILY_STEPS.findIndex((s) => s.key === tb.dailyStatus);
            return (
              <div key={tb.id} className="rounded-2xl bg-white/80 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#102B50]">
                    {tb.bookingCode} • {tb.startTime}–{tb.endTime}
                  </span>
                  <StatusBadge status={tb.dailyStatus} />
                </div>
                {tb.dailyStatus !== "POSTPONED" && (
                  <div className="grid grid-cols-5 gap-1">
                    {DAILY_STEPS.map((step, idx) => (
                      <div key={step.key} className="space-y-1">
                        <div
                          className={`h-1.5 rounded-full ${
                            currentIdx >= idx ? "bg-[#1E5BB8]" : "bg-[#102B50]/10"
                          }`}
                        />
                        <p className="text-[10px] text-center text-[#4E607A]">{step.label}</p>
                      </div>
                    ))}
                  </div>
                )}
                {tb.dailyStatusNote && (
                  <p className="text-[11px] text-[#102B50] bg-[#E6F0FD]/55 rounded-lg px-2.5 py-1">
                    {tb.dailyStatusNote}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <MobilePillTabs
        value={activeTab}
        onChange={(tab) => {
          setActiveTab(tab);
          if (tab === "H_PRACTICE") {
            setForm((p) => ({ ...p, sessionType: "H_PRACTICE", startTime: "07:00", endTime: "07:45" }));
          } else if (tab === "ROAD_PRACTICE") {
            setForm((p) => ({ ...p, sessionType: "ROAD_PRACTICE", startTime: "09:00", endTime: "10:00" }));
          }
        }}
        items={[
          { key: "H_PRACTICE", label: "H-Practice" },
          { key: "ROAD_PRACTICE", label: "Road Practice" },
          { key: "ALL", label: "All", count: bookings.length },
        ]}
      />

      {loading ? (
        <LoadingState label="Loading bookings..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          title="No Sessions Yet"
          description="Tap Book Session above to request an open slot."
        />
      ) : (
        <div className="space-y-3">
          {filteredBookings.map((b) => {
            const dur = b.practiceType?.defaultDurationMinutes ?? 45;
            const estWait = b.queuePosition ? b.queuePosition * dur : null;
            return (
              <div key={b.id} className="veena-card p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#1E5BB8]">{b.bookingCode}</p>
                    <p className="text-sm font-semibold text-[#102B50]">
                      {b.sessionType.replace("_", " ")}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge status={b.status} />
                    {b.status !== "CANCELLED" && b.status !== "COMPLETED" && (
                      <StatusBadge status={b.dailyStatus} />
                    )}
                  </div>
                </div>

                <div className="text-xs text-[#4E607A] space-y-1">
                  <p className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#1E5BB8]" />
                    {new Date(b.scheduledDate).toLocaleDateString("en-IN")} • {b.startTime}–
                    {b.endTime}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
                    {b.instructor.user.fullName}
                  </p>
                  {b.vehicle && (
                    <p className="flex items-center gap-1.5">
                      <Car className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      {b.vehicle.registrationNumber}
                    </p>
                  )}
                  {b.queuePosition && (
                    <p className="font-semibold text-[#9B6B16] inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      Queue #{b.queuePosition} (~{estWait} min est.)
                    </p>
                  )}
                </div>

                {["PENDING", "CONFIRMED", "WAITING"].includes(b.status) && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleTarget(b);
                        setRescheduleForm({
                          scheduledDate: b.scheduledDate.slice(0, 10),
                          startTime: b.startTime,
                          endTime: b.endTime,
                        });
                      }}
                      className="flex-1 min-h-[38px] veena-btn-secondary text-xs font-semibold"
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => cancelBooking(b.id)}
                      className="min-h-[38px] px-4 rounded-xl border border-red-200 bg-red-50/75 text-xs font-semibold text-[#C84B47]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Book Session Sheet */}
      <MobileBottomSheet
        open={bookSheetOpen}
        onClose={() => setBookSheetOpen(false)}
        title="Book Practice Session"
        subtitle="Pick a scheduled slot or request custom timing"
      >
        {availableSessions.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
              Open Scheduled Slots
            </h3>
            {availableSessions.slice(0, 4).map((ps) => {
              const activeCount = ps.bookings.filter((b) =>
                ["CONFIRMED", "PENDING"].includes(b.status)
              ).length;
              const practiceType = ps.practiceType!;
              const isH = practiceType.sessionType === "H_PRACTICE";
              const isFull = activeCount >= ps.capacity;
              return (
                <div key={ps.id} className="veena-card p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1E5BB8]">{practiceType.name}</span>
                    <span className="text-[#4E607A]">
                      {new Date(ps.scheduledDate).toLocaleDateString("en-IN")} • {ps.startTime}
                    </span>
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
                    className="w-full min-h-[38px] veena-btn-primary text-xs font-semibold disabled:opacity-50"
                  >
                    {isH && isFull ? "Join H-Queue" : "Book This Slot"}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitBooking(form);
          }}
          className="veena-card p-4 space-y-3"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
            Custom Slot Request
          </h3>
          <select
            value={form.sessionType}
            onChange={(e) =>
              setForm({
                ...form,
                sessionType: e.target.value as "H_PRACTICE" | "ROAD_PRACTICE" | "BASICS" | "MOCK_TEST",
              })
            }
            className="w-full px-3 py-2.5 veena-input text-sm"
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
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="time"
              required
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
            <input
              type="time"
              required
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit Booking Request"}
          </button>
        </form>
      </MobileBottomSheet>

      {/* Reschedule Sheet */}
      <MobileBottomSheet
        open={rescheduleTarget !== null}
        onClose={() => setRescheduleTarget(null)}
        title={`Reschedule ${rescheduleTarget?.bookingCode ?? ""}`}
      >
        <form onSubmit={handleReschedule} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">New Date</label>
            <input
              type="date"
              required
              value={rescheduleForm.scheduledDate}
              onChange={(e) =>
                setRescheduleForm({ ...rescheduleForm, scheduledDate: e.target.value })
              }
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Start</label>
              <input
                type="time"
                required
                value={rescheduleForm.startTime}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, startTime: e.target.value })
                }
                className="w-full px-3 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">End</label>
              <input
                type="time"
                required
                value={rescheduleForm.endTime}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, endTime: e.target.value })
                }
                className="w-full px-3 py-2.5 veena-input text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {submitting ? "Updating..." : "Confirm Reschedule"}
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
