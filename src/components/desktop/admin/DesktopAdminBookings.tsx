"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  Clock,
  Edit3,
  MapPin,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  ACTIVITY_TYPE_META,
  ACTIVITY_TYPE_OPTIONS,
  DUTY_TASK_STATUS_OPTIONS,
  type DutyTaskStatusValue,
  type InstructorActivityTypeValue,
} from "@/lib/portal/instructor-schedule";
import { formatTime12h, getIstDateKey } from "@/lib/timezone";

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
  rescheduledFromDate?: string | null;
  rescheduledFromTime?: string | null;
  cancelledReason?: string | null;
  student: {
    id: string;
    studentCode: string;
    user: { fullName: string; phone: string; avatarUrl?: string | null };
  };
  instructor: { id: string; user: { fullName: string } };
  vehicle?: { id: string; registrationNumber: string; makeModel: string; status: string } | null;
  practiceType?: { name: string; defaultDurationMinutes: number } | null;
  attendance?: { id: string; status: string; correctionNote?: string | null } | null;
}

interface QueueHistoryRow {
  id: string;
  scheduledDate: string;
  startTime: string;
  position: number;
  status: string;
  promotedAt?: string | null;
  updatedAt: string;
  student: { studentCode: string; user: { fullName: string } };
  booking: { bookingCode: string; status: string; dailyStatus: string };
}

interface SelectOption {
  id: string;
  label: string;
}

type OpsTab = "roster" | "h_queue" | "road_scheduler" | "duties";

interface OperationalDutyRow {
  id: string;
  sessionCode: string;
  activityType: InstructorActivityTypeValue | null;
  title: string | null;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  location: string | null;
  notes: string | null;
  taskStatus: DutyTaskStatusValue;
  instructor: { id: string; user: { fullName: string } };
  vehicle?: { id: string; registrationNumber: string; makeModel: string } | null;
  dutyStudents: Array<{
    id: string;
    studentId: string;
    hQueueStatus: string;
    student: {
      id: string;
      studentCode: string;
      user: { fullName: string };
    };
  }>;
}

function toDurationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
}

export function DesktopAdminBookings() {
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [duties, setDuties] = useState<OperationalDutyRow[]>([]);
  const [hPracticeCapacity, setHPracticeCapacity] = useState(1);
  const [hQueueHistory, setHQueueHistory] = useState<QueueHistoryRow[]>([]);
  const [students, setStudents] = useState<Array<{ id: string; studentCode: string; assignedInstructorId?: string | null; user: { fullName: string } }>>([]);
  const [instructors, setInstructors] = useState<SelectOption[]>([]);
  const [vehicles, setVehicles] = useState<Array<{ id: string; registrationNumber: string; makeModel: string; status: string }>>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<OpsTab>(() => {
    if (typeof window !== "undefined") {
      const st = new URLSearchParams(window.location.search).get("sessionType");
      if (st === "H_PRACTICE") return "h_queue";
      if (st === "ROAD_PRACTICE") return "road_scheduler";
    }
    return "roster";
  });

  // Filters
  const todayIso = getIstDateKey();
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [showAllDates, setShowAllDates] = useState(false);
  const [search, setSearch] = useState("");
  const [practiceFilter, setPracticeFilter] = useState("");
  const [instructorFilter, setInstructorFilter] = useState("");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [dailyStatusFilter, setDailyStatusFilter] = useState("");

  // Create form
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    studentId: "",
    instructorId: "",
    vehicleId: "",
    sessionType: "H_PRACTICE",
    scheduledDate: todayIso,
    startTime: "07:00",
    endTime: "07:45",
    location: "",
  });

  // Operational Duty form
  const [showDutyForm, setShowDutyForm] = useState(false);
  const [editingDutyId, setEditingDutyId] = useState<string | null>(null);
  const [dutyStudentSearch, setDutyStudentSearch] = useState("");
  const [dutyForm, setDutyForm] = useState<{
    instructorId: string;
    activityType: InstructorActivityTypeValue;
    title: string;
    scheduledDate: string;
    startTime: string;
    endTime: string;
    vehicleId: string;
    location: string;
    notes: string;
    taskStatus: DutyTaskStatusValue;
    studentIds: string[];
  }>({
    instructorId: "",
    activityType: "FOUR_WHEELER_ROAD_PRACTICE",
    title: ACTIVITY_TYPE_META.FOUR_WHEELER_ROAD_PRACTICE.label,
    scheduledDate: todayIso,
    startTime: "07:00",
    endTime: "09:00",
    vehicleId: "",
    location: "",
    notes: "",
    taskStatus: "SCHEDULED",
    studentIds: [],
  });

  // Note modal
  const [noteTarget, setNoteTarget] = useState<BookingRow | null>(null);
  const [noteDailyStatus, setNoteDailyStatus] = useState("SCHEDULED");
  const [noteText, setNoteText] = useState("");

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRow | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    scheduledDate: todayIso,
    startTime: "08:00",
    endTime: "08:45",
  });

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState<BookingRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const fetchAll = useCallback(async () => {
    const [bRes, dRes, sRes, iRes, vRes] = await Promise.all([
      fetch("/api/bookings"),
      fetch("/api/practice-sessions?includeDuties=1"),
      fetch("/api/admin/students?minimal=1"),
      fetch("/api/admin/instructors"),
      fetch("/api/admin/vehicles"),
    ]);
    if (!bRes.ok) throw new Error("Failed to load bookings.");
    const bJson = (await bRes.json()) as {
      bookings: BookingRow[];
      hPracticeCapacity?: number;
      hQueueHistory?: QueueHistoryRow[];
    };
    const dutiesList = dRes.ok
      ? ((await dRes.json()) as { practiceSessions: OperationalDutyRow[] }).practiceSessions ?? []
      : [];

    const sList = sRes.ok
      ? ((await sRes.json()) as { students: Array<{ id: string; studentCode: string; assignedInstructorId?: string | null; user: { fullName: string } }> }).students
      : [];
    const iList = iRes.ok
      ? ((await iRes.json()) as { instructors: Array<{ id: string; user: { fullName: string } }> }).instructors.map(
          (i) => ({ id: i.id, label: i.user.fullName })
        )
      : [];
    const vList = vRes.ok
      ? ((await vRes.json()) as { vehicles: Array<{ id: string; registrationNumber: string; makeModel: string; status: string }> }).vehicles
      : [];

    return {
      bookings: bJson.bookings,
      duties: dutiesList,
      hPracticeCapacity: bJson.hPracticeCapacity ?? 1,
      hQueueHistory: bJson.hQueueHistory ?? [],
      students: sList,
      instructors: iList,
      vehicles: vList,
    };
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [bRes, dRes] = await Promise.all([
        fetch("/api/bookings"),
        fetch("/api/practice-sessions?includeDuties=1"),
      ]);
      if (!bRes.ok) throw new Error("Failed to load bookings.");
      const bJson = (await bRes.json()) as {
        bookings: BookingRow[];
        hPracticeCapacity?: number;
        hQueueHistory?: QueueHistoryRow[];
      };
      setBookings(bJson.bookings);
      setHPracticeCapacity(bJson.hPracticeCapacity ?? 1);
      setHQueueHistory(bJson.hQueueHistory ?? []);
      if (dRes.ok) {
        const dJson = (await dRes.json()) as { practiceSessions: OperationalDutyRow[] };
        setDuties(dJson.practiceSessions ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading operations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (active) {
          setBookings(res.bookings);
          setDuties(res.duties);
          setHPracticeCapacity(res.hPracticeCapacity);
          setHQueueHistory(res.hQueueHistory);
          setStudents(res.students);
          setInstructors(res.instructors);
          setVehicles(res.vehicles);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error loading operations");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  async function patchBooking(id: string, payload: Record<string, unknown>, successMsg?: string) {
    setActionError(null);
    setActionSuccess(null);
    setActionBusyId(id);
    try {
      const res = await fetch(`/api/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error ?? "Could not update session.");
        return false;
      }
      if (successMsg) setActionSuccess(successMsg);
      await load();
      return true;
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        vehicleId: form.vehicleId || null,
        location: form.location.trim() || null,
      }),
    });
    if (res.ok) {
      setShowAdd(false);
      setActionSuccess("Training session scheduled.");
      await load();
    } else {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(d.error || "Could not create booking.");
    }
  }

  function resetDutyForm() {
    setEditingDutyId(null);
    setDutyStudentSearch("");
    setDutyForm({
      instructorId: instructors[0]?.id ?? "",
      activityType: "FOUR_WHEELER_ROAD_PRACTICE",
      title: ACTIVITY_TYPE_META.FOUR_WHEELER_ROAD_PRACTICE.label,
      scheduledDate: selectedDate || todayIso,
      startTime: "07:00",
      endTime: "09:00",
      vehicleId: "",
      location: "",
      notes: "",
      taskStatus: "SCHEDULED",
      studentIds: [],
    });
  }

  async function handleSaveDuty(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setActionBusyId(editingDutyId ?? "create-duty");
    try {
      const endpoint = editingDutyId
        ? `/api/practice-sessions/${editingDutyId}`
        : "/api/practice-sessions";
      const method = editingDutyId ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isOperationalDuty: true,
          instructorId: dutyForm.instructorId,
          activityType: dutyForm.activityType,
          title: dutyForm.title.trim() || ACTIVITY_TYPE_META[dutyForm.activityType].label,
          scheduledDate: dutyForm.scheduledDate,
          startTime: dutyForm.startTime,
          endTime: dutyForm.endTime,
          vehicleId: dutyForm.vehicleId || null,
          location: dutyForm.location.trim() || null,
          notes: dutyForm.notes.trim() || null,
          taskStatus: dutyForm.taskStatus,
          studentIds: dutyForm.studentIds,
        }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error ?? "Unable to save instructor duty.");
        return;
      }
      setShowDutyForm(false);
      resetDutyForm();
      setActionSuccess(
        editingDutyId ? "Instructor duty updated." : "Instructor duty assigned."
      );
      await load();
    } finally {
      setActionBusyId(null);
    }
  }

  async function updateDutyStatus(dutyId: string, taskStatus: DutyTaskStatusValue) {
    setActionError(null);
    setActionSuccess(null);
    setActionBusyId(dutyId);
    try {
      const res = await fetch(`/api/practice-sessions/${dutyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskStatus }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error ?? "Unable to update duty status.");
        return;
      }
      setActionSuccess(`Duty status updated to ${taskStatus.replace("_", " ").toLowerCase()}.`);
      await load();
    } finally {
      setActionBusyId(null);
    }
  }

  async function deleteDuty(dutyId: string) {
    setActionError(null);
    setActionSuccess(null);
    setActionBusyId(dutyId);
    try {
      const res = await fetch(`/api/practice-sessions/${dutyId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error ?? "Unable to remove duty.");
        return;
      }
      setActionSuccess("Instructor duty removed.");
      await load();
    } finally {
      setActionBusyId(null);
    }
  }

  async function markAttendance(b: BookingRow, status: "PRESENT" | "ABSENT" | "LATE") {
    setActionError(null);
    setActionSuccess(null);
    if (!b.student.id) {
      setActionError("Guest practice bookings do not use student attendance records. Update booking status directly instead.");
      return;
    }
    const res = await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingId: b.id,
        studentId: b.student.id,
        instructorId: b.instructor.id,
        date: b.scheduledDate.slice(0, 10),
        status,
      }),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(d.error || "Could not mark attendance.");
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
      "Session status & note updated."
    );
    if (ok) setNoteTarget(null);
  }

  async function submitReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    const ok = await patchBooking(
      rescheduleTarget.id,
      {
        action: "RESCHEDULE",
        scheduledDate: rescheduleForm.scheduledDate,
        startTime: rescheduleForm.startTime,
        endTime: rescheduleForm.endTime,
      },
      `Booking ${rescheduleTarget.bookingCode} rescheduled.`
    );
    if (ok) setRescheduleTarget(null);
  }

  async function submitCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    const ok = await patchBooking(
      cancelTarget.id,
      { status: "CANCELLED", cancelledReason: cancelReason || "Cancelled by admin" },
      `Booking ${cancelTarget.bookingCode} cancelled.`
    );
    if (ok) {
      setCancelTarget(null);
      setCancelReason("");
    }
  }

  const dateScopedBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (showAllDates) return true;
      return getIstDateKey(b.scheduledDate) === selectedDate;
    });
  }, [bookings, selectedDate, showAllDates]);

  const dateScopedDuties = useMemo(() => {
    return duties.filter((d) => {
      if (!showAllDates && getIstDateKey(d.scheduledDate) !== selectedDate) {
        return false;
      }
      if (instructorFilter && d.instructor.id !== instructorFilter) return false;
      return true;
    });
  }, [duties, selectedDate, showAllDates, instructorFilter]);

  const rosterSummary = useMemo(() => {
    const active = dateScopedBookings.filter((b) => b.status !== "CANCELLED");
    const uniqueStudents = new Set(active.map((b) => b.student.id)).size;
    return {
      totalStudents: uniqueStudents,
      scheduled: active.filter((b) => b.dailyStatus === "SCHEDULED").length,
      called: active.filter((b) => b.dailyStatus === "CALLED").length,
      waiting: active.filter((b) => b.dailyStatus === "WAITING" || b.status === "WAITING").length,
      practising: active.filter((b) => b.dailyStatus === "PRACTISING").length,
      completed: active.filter((b) => b.dailyStatus === "COMPLETED" || b.status === "COMPLETED").length,
      postponed: active.filter((b) => b.dailyStatus === "POSTPONED").length,
    };
  }, [dateScopedBookings]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dateScopedBookings.filter((b) => {
      if (practiceFilter && b.sessionType !== practiceFilter) return false;
      if (instructorFilter && b.instructor.id !== instructorFilter) return false;
      if (vehicleFilter && b.vehicle?.id !== vehicleFilter) return false;
      if (dailyStatusFilter && b.dailyStatus !== dailyStatusFilter) return false;
      if (q) {
        const hit =
          b.student.user.fullName.toLowerCase().includes(q) ||
          b.student.studentCode.toLowerCase().includes(q) ||
          b.bookingCode.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [dateScopedBookings, practiceFilter, instructorFilter, vehicleFilter, dailyStatusFilter, search]);

  const hPracticeActive = useMemo(
    () =>
      dateScopedBookings.filter(
        (b) =>
          b.sessionType === "H_PRACTICE" &&
          (b.status === "CONFIRMED" || b.status === "PENDING") &&
          b.dailyStatus !== "POSTPONED"
      ),
    [dateScopedBookings]
  );

  const hPracticePractising = useMemo(
    () => hPracticeActive.find((b) => b.dailyStatus === "PRACTISING") ?? null,
    [hPracticeActive]
  );

  const hPracticeWaiting = useMemo(
    () =>
      dateScopedBookings
        .filter((b) => b.sessionType === "H_PRACTICE" && b.status === "WAITING")
        .sort((a, b) => (a.queuePosition ?? 999) - (b.queuePosition ?? 999)),
    [dateScopedBookings]
  );

  const roadBookings = useMemo(
    () => dateScopedBookings.filter((b) => b.sessionType === "ROAD_PRACTICE"),
    [dateScopedBookings]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Daily Operations & Session Control</h1>
          <p className="text-sm text-[#4E607A]">
            Coordinate daily student roster, H-practice single-track queue, road-practice schedules, and attendance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowAdd(false);
              if (!showDutyForm) resetDutyForm();
              setShowDutyForm((v) => !v);
              setActiveTab("duties");
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-secondary text-xs font-semibold"
          >
            <Plus className="h-4 w-4 text-[#1E5BB8]" />
            Assign Instructor Duty
          </button>
          <button
            type="button"
            onClick={() => {
              setShowDutyForm(false);
              setShowAdd((v) => !v);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-primary text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Schedule Session
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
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

      {/* Module Tabs + Date Control */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["roster", "Today's Operations"],
              ["h_queue", `H-Practice Queue (${hPracticeWaiting.length})`],
              ["road_scheduler", `Road Practice Scheduler (${roadBookings.length})`],
              ["duties", `Instructor Duties (${dateScopedDuties.length})`],
            ] as Array<[OpsTab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
                activeTab === key
                  ? "bg-[#1E5BB8] text-white shadow-xs"
                  : "veena-btn-secondary text-[#4E607A] hover:text-[#102B50]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Calendar className="h-4 w-4 text-[#1E5BB8]" />
          <input
            type="date"
            disabled={showAllDates}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 veena-input text-xs disabled:opacity-50"
            aria-label="Operational date"
          />
          <label className="inline-flex items-center gap-1.5 text-[#4E607A] font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={showAllDates}
              onChange={(e) => setShowAllDates(e.target.checked)}
              className="rounded accent-[#1E5BB8]"
            />
            All Dates
          </label>
        </div>
      </div>

      {/* Create Session Drawer */}
      {showAdd && (
        <form onSubmit={handleCreate} className="veena-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            required
            value={form.studentId}
            onChange={(e) => setForm({ ...form, studentId: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          >
            <option value="">Select Student...</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.user.fullName} ({s.studentCode})
              </option>
            ))}
          </select>
          <select
            required
            value={form.instructorId}
            onChange={(e) => setForm({ ...form, instructorId: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          >
            <option value="">Select Instructor...</option>
            {instructors.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label}
              </option>
            ))}
          </select>
          <select
            value={form.vehicleId}
            onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          >
            <option value="">Select Vehicle (optional)...</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.registrationNumber} ({v.status})
              </option>
            ))}
          </select>
          <select
            value={form.sessionType}
            onChange={(e) => setForm({ ...form, sessionType: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          >
            <option value="H_PRACTICE">H-Practice</option>
            <option value="ROAD_PRACTICE">Road Practice</option>
            <option value="BASICS">Basics</option>
            <option value="MOCK_TEST">Mock Test</option>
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
          <input
            type="text"
            placeholder="Location (optional)"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            className="px-3 py-2 veena-input text-sm lg:col-span-3"
          />
          <button type="submit" className="px-4 py-2 veena-btn-primary text-xs font-semibold">
            Create Booking
          </button>
        </form>
      )}

      {/* Assign / Edit Instructor Operational Duty Drawer */}
      {showDutyForm && (
        <form onSubmit={handleSaveDuty} className="veena-card p-5 space-y-4 border-[#1E5BB8]/25">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#102B50]">
              {editingDutyId ? "Edit Instructor Operational Duty" : "Assign Instructor Operational Duty"}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowDutyForm(false);
                resetDutyForm();
              }}
              className="text-xs text-[#4E607A] hover:text-[#102B50]"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              required
              value={dutyForm.instructorId}
              onChange={(e) => setDutyForm({ ...dutyForm, instructorId: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
              aria-label="Duty instructor"
            >
              <option value="">Select Instructor...</option>
              {instructors.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
            <select
              required
              value={dutyForm.activityType}
              onChange={(e) => {
                const nextType = e.target.value as InstructorActivityTypeValue;
                const prevDefault = ACTIVITY_TYPE_META[dutyForm.activityType].label;
                const shouldSyncTitle = !dutyForm.title.trim() || dutyForm.title === prevDefault;
                setDutyForm({
                  ...dutyForm,
                  activityType: nextType,
                  title: shouldSyncTitle ? ACTIVITY_TYPE_META[nextType].label : dutyForm.title,
                });
              }}
              className="px-3 py-2 veena-input text-sm"
              aria-label="Activity type"
            >
              {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Activity Name / Title"
              value={dutyForm.title}
              onChange={(e) => setDutyForm({ ...dutyForm, title: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
            />
            <select
              value={dutyForm.taskStatus}
              onChange={(e) =>
                setDutyForm({ ...dutyForm, taskStatus: e.target.value as DutyTaskStatusValue })
              }
              className="px-3 py-2 veena-input text-sm"
              aria-label="Task status"
            >
              {DUTY_TASK_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={dutyForm.scheduledDate}
              onChange={(e) => setDutyForm({ ...dutyForm, scheduledDate: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
              aria-label="Duty date"
            />
            <input
              type="time"
              required
              value={dutyForm.startTime}
              onChange={(e) => setDutyForm({ ...dutyForm, startTime: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
              aria-label="Start time"
            />
            <input
              type="time"
              required
              value={dutyForm.endTime}
              onChange={(e) => setDutyForm({ ...dutyForm, endTime: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
              aria-label="End time"
            />
            <select
              value={dutyForm.vehicleId}
              onChange={(e) => setDutyForm({ ...dutyForm, vehicleId: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
              aria-label="Vehicle"
            >
              <option value="">Vehicle (optional)...</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNumber} ({v.makeModel})
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Location (e.g. Changanassery Ground / RTO Track)"
              value={dutyForm.location}
              onChange={(e) => setDutyForm({ ...dutyForm, location: e.target.value })}
              className="px-3 py-2 veena-input text-sm sm:col-span-2"
            />
            <input
              type="text"
              placeholder="Additional instructions for instructor..."
              value={dutyForm.notes}
              onChange={(e) => setDutyForm({ ...dutyForm, notes: e.target.value })}
              className="px-3 py-2 veena-input text-sm sm:col-span-2"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold text-[#102B50]">
                  Assign Students ({dutyForm.studentIds.length} selected)
                </label>
                {dutyForm.instructorId && (
                  <button
                    type="button"
                    onClick={() => {
                      const assignedIds = students
                        .filter((s) => s.assignedInstructorId === dutyForm.instructorId)
                        .map((s) => s.id);
                      setDutyForm((prev) => ({
                        ...prev,
                        studentIds: Array.from(new Set([...prev.studentIds, ...assignedIds])),
                      }));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#E6F0FD] text-[#102B50] text-[11px] font-semibold hover:bg-[#1E5BB8] hover:text-white transition"
                  >
                    Select Instructor&apos;s Students
                  </button>
                )}
                {dutyForm.studentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDutyForm((prev) => ({ ...prev, studentIds: [] }))}
                    className="px-2 py-1 rounded-lg bg-white text-[#4E607A] border border-[#102B50]/10 text-[11px] font-semibold"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                type="search"
                placeholder="Filter students..."
                value={dutyStudentSearch}
                onChange={(e) => setDutyStudentSearch(e.target.value)}
                className="px-3 py-1.5 veena-input text-xs sm:w-64"
              />
            </div>
            <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-2.5 rounded-2xl bg-[#F0F5FC]/80 border border-white">
              {students
                .filter((s) => {
                  const q = dutyStudentSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    s.user.fullName.toLowerCase().includes(q) ||
                    s.studentCode.toLowerCase().includes(q)
                  );
                })
                .map((s) => {
                  const checked = dutyForm.studentIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs cursor-pointer border transition ${
                        checked
                          ? "bg-[#E6F0FD] border-[#1E5BB8]/30 text-[#102B50] font-semibold"
                          : "bg-white/75 border-white text-[#4E607A]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setDutyForm((prev) => ({
                            ...prev,
                            studentIds: e.target.checked
                              ? [...prev.studentIds, s.id]
                              : prev.studentIds.filter((id) => id !== s.id),
                          }));
                        }}
                        className="accent-[#1E5BB8]"
                      />
                      <span className="truncate">
                        {s.user.fullName} ({s.studentCode})
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowDutyForm(false);
                resetDutyForm();
              }}
              className="px-4 py-2 veena-btn-secondary text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionBusyId === (editingDutyId ?? "create-duty")}
              className="px-5 py-2 veena-btn-primary text-xs font-semibold"
            >
              {editingDutyId ? "Save Duty Changes" : "Assign Duty"}
            </button>
          </div>
        </form>
      )}

      {/* Daily Status & Note Modal */}
      {noteTarget && (
        <form onSubmit={submitNote} className="veena-card p-5 space-y-3 border-[#1E5BB8]/30">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#102B50]">
              Update Daily Status & Note — {noteTarget.student.user.fullName} ({noteTarget.bookingCode})
            </h3>
            <button type="button" onClick={() => setNoteTarget(null)} className="text-xs text-[#4E607A]">
              Close
            </button>
          </div>
          {noteTarget.dailyStatusUpdatedAt && (
            <p className="text-[11px] text-[#4E607A]">
              Last updated: {new Date(noteTarget.dailyStatusUpdatedAt).toLocaleString()}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={noteDailyStatus}
              onChange={(e) => setNoteDailyStatus(e.target.value)}
              className="px-3 py-2 veena-input text-xs font-semibold"
            >
              <option value="SCHEDULED">SCHEDULED</option>
              <option value="CALLED">CALLED</option>
              <option value="WAITING">WAITING</option>
              <option value="PRACTISING">PRACTISING</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="POSTPONED">POSTPONED</option>
            </select>
            <input
              placeholder="Add session note (e.g. reverse alignment feedback)..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              className="sm:col-span-2 px-3 py-2 veena-input text-xs"
            />
          </div>
          <button type="submit" className="px-4 py-2 veena-btn-primary text-xs font-semibold">
            Save Status & Note
          </button>
        </form>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <form onSubmit={submitReschedule} className="veena-card p-5 space-y-3 border-[#1E5BB8]/30">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#102B50]">
              Reschedule {rescheduleTarget.bookingCode} — {rescheduleTarget.student.user.fullName}
            </h3>
            <button type="button" onClick={() => setRescheduleTarget(null)} className="text-xs text-[#4E607A]">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="date"
              required
              value={rescheduleForm.scheduledDate}
              onChange={(e) => setRescheduleForm({ ...rescheduleForm, scheduledDate: e.target.value })}
              className="px-3 py-2 veena-input text-xs"
            />
            <input
              type="time"
              required
              value={rescheduleForm.startTime}
              onChange={(e) => setRescheduleForm({ ...rescheduleForm, startTime: e.target.value })}
              className="px-3 py-2 veena-input text-xs"
            />
            <input
              type="time"
              required
              value={rescheduleForm.endTime}
              onChange={(e) => setRescheduleForm({ ...rescheduleForm, endTime: e.target.value })}
              className="px-3 py-2 veena-input text-xs"
            />
            <button type="submit" className="px-4 py-2 veena-btn-primary text-xs font-semibold">
              Confirm Reschedule
            </button>
          </div>
        </form>
      )}

      {/* Cancel Modal */}
      {cancelTarget && (
        <form onSubmit={submitCancel} className="veena-card p-5 space-y-3 border-red-200/80">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#102B50]">
              Cancel Booking {cancelTarget.bookingCode} — {cancelTarget.student.user.fullName}
            </h3>
            <button type="button" onClick={() => setCancelTarget(null)} className="text-xs text-[#4E607A]">
              Close
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              placeholder="Cancellation reason..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="flex-1 px-3 py-2 veena-input text-xs"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#C84B47] text-white text-xs font-semibold">
              Confirm Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingState label="Loading Daily Operations..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          {/* MODULE 1: TODAY'S OPERATIONS */}
          {activeTab === "roster" && (
            <div className="space-y-5">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {[
                  ["Total Students", rosterSummary.totalStudents, "text-[#102B50]"],
                  ["Scheduled", rosterSummary.scheduled, "text-[#102B50]"],
                  ["Called", rosterSummary.called, "text-[#9B6B16]"],
                  ["Waiting", rosterSummary.waiting, "text-[#9B6B16]"],
                  ["Practising", rosterSummary.practising, "text-[#1E5BB8]"],
                  ["Completed", rosterSummary.completed, "text-[#102B50]"],
                  ["Postponed", rosterSummary.postponed, "text-[#B83B37]"],
                ].map(([label, val, color]) => (
                  <div key={String(label)} className="veena-card p-3.5 text-center">
                    <p className={`text-2xl font-light ${color}`}>{val}</p>
                    <p className="text-[11px] font-medium text-[#4E607A] mt-0.5">{label}</p>
                  </div>
                ))}
              </div>

              {/* Filters */}
              <div className="veena-card p-4 flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
                  <input
                    type="search"
                    placeholder="Search student name, reg code, or booking..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 veena-input text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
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
                    value={instructorFilter}
                    onChange={(e) => setInstructorFilter(e.target.value)}
                    className="px-3 py-2 veena-input text-xs"
                  >
                    <option value="">All Instructors</option>
                    {instructors.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={vehicleFilter}
                    onChange={(e) => setVehicleFilter(e.target.value)}
                    className="px-3 py-2 veena-input text-xs"
                  >
                    <option value="">All Vehicles</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber}
                      </option>
                    ))}
                  </select>
                  <select
                    value={dailyStatusFilter}
                    onChange={(e) => setDailyStatusFilter(e.target.value)}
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
              </div>

              {/* Centralized Daily Roster Table */}
              {filteredRoster.length === 0 ? (
                <EmptyState
                  title="No Sessions for Selected Filters"
                  description="Adjust the date or filters above, or schedule a new training session."
                />
              ) : (
                <div className="veena-card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F0F5FC]/80 border-b border-[#102B50]/[0.06] text-[#4E607A]">
                        <tr>
                          <th className="py-3 px-3 font-semibold">#</th>
                          <th className="py-3 px-3 font-semibold">Student</th>
                          <th className="py-3 px-3 font-semibold">Practice</th>
                          <th className="py-3 px-3 font-semibold">Time</th>
                          <th className="py-3 px-3 font-semibold">Instructor</th>
                          <th className="py-3 px-3 font-semibold">Vehicle</th>
                          <th className="py-3 px-3 font-semibold">Daily Status</th>
                          <th className="py-3 px-3 font-semibold">Attendance</th>
                          <th className="py-3 px-3 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#102B50]/[0.06]">
                        {filteredRoster.map((b, idx) => {
                          const initials = b.student.user.fullName
                            .split(" ")
                            .map((p) => p[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase();
                          return (
                            <tr key={b.id} className="hover:bg-white/50 transition">
                              <td className="py-3 px-3 font-semibold text-[#102B50]">
                                {b.queuePosition ? `Q#${b.queuePosition}` : idx + 1}
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-2.5">
                                  {b.student.user.avatarUrl ? (
                                    <div
                                      className="h-8 w-8 rounded-full bg-cover bg-center border border-white shrink-0"
                                      style={{ backgroundImage: `url(${b.student.user.avatarUrl})` }}
                                    />
                                  ) : (
                                    <div className="h-8 w-8 rounded-full bg-[#E6F0FD] text-[#102B50] flex items-center justify-center text-[11px] font-semibold shrink-0">
                                      {initials}
                                    </div>
                                  )}
                                  <div>
                                    <p className="font-semibold text-[#102B50]">{b.student.user.fullName}</p>
                                    <p className="text-[11px] text-[#4E607A]">{b.student.studentCode}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <p className="font-medium text-[#102B50]">{b.sessionType.replace("_", " ")}</p>
                                <p className="text-[11px] text-[#4E607A]">{b.bookingCode}</p>
                              </td>
                              <td className="py-3 px-3 text-[#4E607A]">
                                <p className="font-medium text-[#102B50]">
                                  {b.startTime}–{b.endTime}
                                </p>
                                <p className="text-[11px]">{new Date(b.scheduledDate).toLocaleDateString()}</p>
                              </td>
                              <td className="py-3 px-3 text-[#102B50]">{b.instructor.user.fullName}</td>
                              <td className="py-3 px-3">
                                <select
                                  value={b.vehicle?.id ?? ""}
                                  onChange={(e) =>
                                    patchBooking(
                                      b.id,
                                      { vehicleId: e.target.value || null },
                                      "Vehicle updated."
                                    )
                                  }
                                  className="px-2 py-1 veena-input !rounded-lg text-[11px]"
                                  aria-label={`Vehicle for ${b.bookingCode}`}
                                >
                                  <option value="">Unassigned</option>
                                  {vehicles.map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {v.registrationNumber}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3 px-3">
                                <div className="space-y-1">
                                  <StatusBadge status={b.status === "CANCELLED" ? "CANCELLED" : b.dailyStatus} />
                                  {b.dailyStatusUpdatedAt && (
                                    <p className="text-[10px] text-[#7C8CA3]">
                                      {new Date(b.dailyStatusUpdatedAt).toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </p>
                                  )}
                                  {b.dailyStatusNote && (
                                    <p className="text-[11px] text-[#4E607A] max-w-[140px] truncate" title={b.dailyStatusNote}>
                                      {b.dailyStatusNote}
                                    </p>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                {b.attendance ? (
                                  <StatusBadge status={b.attendance.status} />
                                ) : (
                                  <div className="flex items-center gap-1">
                                    {(["PRESENT", "LATE", "ABSENT"] as const).map((att) => (
                                      <button
                                        key={att}
                                        type="button"
                                        onClick={() => markAttendance(b, att)}
                                        className="px-1.5 py-0.5 rounded-md bg-[#F0F5FC] hover:bg-[#E6F0FD] text-[10px] font-semibold text-[#102B50] border border-white/80"
                                        title={`Mark ${att}`}
                                      >
                                        {att[0]}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right">
                                <div className="flex flex-wrap items-center justify-end gap-1">
                                  {b.status !== "CANCELLED" && b.status !== "COMPLETED" && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={actionBusyId === b.id}
                                        onClick={() =>
                                          patchBooking(b.id, { dailyStatus: "CALLED" }, "Student called.")
                                        }
                                        className="px-2 py-1 rounded-lg bg-amber-50 text-[#9B6B16] text-[11px] font-semibold hover:bg-amber-100 disabled:opacity-50"
                                        title="Call student"
                                      >
                                        Call
                                      </button>
                                      <button
                                        type="button"
                                        disabled={actionBusyId === b.id}
                                        onClick={() =>
                                          patchBooking(b.id, { dailyStatus: "PRACTISING" }, "Session started.")
                                        }
                                        className="px-2 py-1 rounded-lg bg-[#E6F0FD] text-[#102B50] text-[11px] font-semibold hover:bg-[#1E5BB8] hover:text-white disabled:opacity-50"
                                        title="Mark practising"
                                      >
                                        Start
                                      </button>
                                      <button
                                        type="button"
                                        disabled={actionBusyId === b.id}
                                        onClick={() =>
                                          patchBooking(
                                            b.id,
                                            { status: "COMPLETED", dailyStatus: "COMPLETED" },
                                            "Session completed."
                                          )
                                        }
                                        className="px-2 py-1 rounded-lg bg-[#1E5BB8] text-white text-[11px] font-semibold hover:bg-[#102B50] disabled:opacity-50"
                                        title="Complete session"
                                      >
                                        {actionBusyId === b.id ? "..." : "Done"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          patchBooking(b.id, { dailyStatus: "POSTPONED" }, "Session postponed.")
                                        }
                                        className="px-2 py-1 rounded-lg bg-red-50 text-[#B83B37] text-[11px] font-semibold"
                                        title="Postpone"
                                      >
                                        Postpone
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
                                    className="p-1.5 rounded-lg veena-btn-secondary"
                                    title="Daily Status & Note"
                                  >
                                    <MessageSquare className="h-3.5 w-3.5 text-[#1E5BB8]" />
                                  </button>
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
                                    className="p-1.5 rounded-lg veena-btn-secondary"
                                    title="Reschedule"
                                  >
                                    <RefreshCw className="h-3.5 w-3.5 text-[#102B50]" />
                                  </button>
                                  {b.status !== "CANCELLED" && b.status !== "COMPLETED" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCancelTarget(b);
                                        setCancelReason("");
                                      }}
                                      className="p-1.5 rounded-lg bg-red-50 text-[#C84B47]"
                                      title="Cancel booking"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MODULE 2: H-PRACTICE QUEUE */}
          {activeTab === "h_queue" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="veena-panel p-5 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5BB8]">
                    H-Practice Track Status
                  </span>
                  <h2 className="text-xl font-semibold text-[#102B50]">
                    {hPracticePractising
                      ? `Occupied — ${hPracticePractising.student.user.fullName}`
                      : hPracticeActive.length >= hPracticeCapacity
                        ? `Slot Active (${hPracticeActive.length}/${hPracticeCapacity})`
                        : "Track Available"}
                  </h2>
                  <p className="text-xs text-[#4E607A]">
                    Single-student track occupancy enforced (Capacity: {hPracticeCapacity}).
                  </p>
                </div>

                <div className="veena-card p-5 space-y-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4E607A]">
                    Current / Active Student
                  </span>
                  {hPracticeActive.length === 0 ? (
                    <p className="text-sm text-[#4E607A]">No student currently on the H-track.</p>
                  ) : (
                    hPracticeActive.map((act) => (
                      <div key={act.id} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-[#102B50]">
                            {act.student.user.fullName} ({act.startTime})
                          </p>
                          <StatusBadge status={act.dailyStatus} />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              patchBooking(act.id, { dailyStatus: "PRACTISING" }, "Marked practising.")
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F0FD] text-[#102B50] text-xs font-semibold"
                          >
                            <Play className="h-3 w-3" />
                            Practising
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchBooking(
                                act.id,
                                { status: "COMPLETED", dailyStatus: "COMPLETED" },
                                "H-practice completed & queue promoted."
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E5BB8] text-white text-xs font-semibold"
                          >
                            <Check className="h-3 w-3" />
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchBooking(act.id, { dailyStatus: "POSTPONED" }, "Session postponed.")
                            }
                            className="px-2.5 py-1 rounded-lg bg-red-50 text-[#B83B37] text-xs font-semibold"
                          >
                            Postpone
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="veena-card p-5 space-y-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9B6B16]">
                    Next in Queue
                  </span>
                  {hPracticeWaiting.length === 0 ? (
                    <p className="text-sm text-[#4E607A]">Waiting queue is empty.</p>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-[#102B50]">
                        #{hPracticeWaiting[0].queuePosition ?? 1} •{" "}
                        {hPracticeWaiting[0].student.user.fullName}
                      </p>
                      <p className="text-xs text-[#4E607A]">
                        Slot: {hPracticeWaiting[0].startTime}–{hPracticeWaiting[0].endTime} •{" "}
                        <span className="font-semibold text-[#9B6B16]">~45 min ESTIMATE</span>
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          patchBooking(
                            hPracticeWaiting[0].id,
                            { action: "CALL_NEXT" },
                            `Called ${hPracticeWaiting[0].student.user.fullName} to H-track.`
                          )
                        }
                        className="w-full px-4 py-2 veena-btn-primary text-xs font-semibold"
                      >
                        Call Next Student
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Waiting Queue List */}
              <div className="veena-card p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#102B50]">
                  Waiting H-Practice Students ({hPracticeWaiting.length})
                </h3>
                {hPracticeWaiting.length === 0 ? (
                  <p className="text-xs text-[#4E607A]">No students waiting in the H-practice queue.</p>
                ) : (
                  <div className="space-y-2.5">
                    {hPracticeWaiting.map((w, idx) => {
                      const estMinutes = (w.queuePosition ?? idx + 1) * 45;
                      return (
                        <div
                          key={w.id}
                          className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <span className="h-8 w-8 rounded-xl bg-amber-50 border border-amber-200 text-[#9B6B16] flex items-center justify-center text-xs font-bold">
                              #{w.queuePosition ?? idx + 1}
                            </span>
                            <div>
                              <p className="text-xs font-semibold text-[#102B50]">
                                {w.student.user.fullName} ({w.student.studentCode})
                              </p>
                              <p className="text-[11px] text-[#4E607A]">
                                {w.bookingCode} • {new Date(w.scheduledDate).toLocaleDateString()} {w.startTime}–{w.endTime} •{" "}
                                <span className="inline-flex items-center gap-1 font-semibold text-[#9B6B16]">
                                  <Clock className="h-3 w-3" />~{estMinutes} min ESTIMATE
                                </span>
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                patchBooking(w.id, { action: "CALL_NEXT" }, "Student called to track.")
                              }
                              className="px-2.5 py-1 veena-btn-primary text-[11px] font-semibold"
                            >
                              Call Next
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                patchBooking(w.id, { dailyStatus: "POSTPONED" }, "Session postponed.")
                              }
                              className="px-2.5 py-1 rounded-lg bg-amber-50 text-[#9B6B16] text-[11px] font-semibold"
                            >
                              Postpone
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTarget(w);
                                setCancelReason("");
                              }}
                              className="px-2.5 py-1 rounded-lg bg-red-50 text-[#B83B37] text-[11px] font-semibold"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Queue History */}
              <div className="veena-card p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#102B50]">Queue Promotion & History</h3>
                {hQueueHistory.length === 0 ? (
                  <p className="text-xs text-[#4E607A]">No queue history recorded yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {hQueueHistory.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-xl bg-[#F0F5FC]/80 border border-white/80 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#102B50] truncate">
                            {h.student.user.fullName}
                          </p>
                          <p className="text-[11px] text-[#4E607A]">
                            {h.booking.bookingCode} • {h.startTime}
                          </p>
                        </div>
                        <StatusBadge status={h.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODULE 3: ROAD PRACTICE SCHEDULER */}
          {activeTab === "road_scheduler" && (
            <div className="space-y-5">
              <div className="veena-card overflow-hidden">
                <div className="px-5 py-4 border-b border-[#102B50]/[0.06] flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-[#102B50]">Road Practice Schedule</h2>
                    <p className="text-xs text-[#4E607A]">
                      Assign instructors and vehicles with automatic time-slot conflict prevention.
                    </p>
                  </div>
                  <UserCheck className="h-4 w-4 text-[#1E5BB8]" />
                </div>
                {roadBookings.length === 0 ? (
                  <p className="text-xs text-[#4E607A] p-6 text-center">
                    No road-practice sessions found for the selected date.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F0F5FC]/80 border-b border-[#102B50]/[0.06] text-[#4E607A]">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Student</th>
                          <th className="py-3 px-4 font-semibold">Date & Time</th>
                          <th className="py-3 px-4 font-semibold">Duration</th>
                          <th className="py-3 px-4 font-semibold">Instructor</th>
                          <th className="py-3 px-4 font-semibold">Vehicle</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#102B50]/[0.06]">
                        {roadBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-white/50 transition">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#102B50]">{b.student.user.fullName}</p>
                              <p className="text-[11px] text-[#4E607A]">{b.bookingCode}</p>
                            </td>
                            <td className="py-3 px-4 text-[#102B50]">
                              {new Date(b.scheduledDate).toLocaleDateString()} • {b.startTime}–{b.endTime}
                            </td>
                            <td className="py-3 px-4 text-[#4E607A]">
                              {toDurationMinutes(b.startTime, b.endTime)} min
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={b.instructor.id}
                                onChange={(e) =>
                                  patchBooking(
                                    b.id,
                                    { instructorId: e.target.value },
                                    "Instructor reassigned."
                                  )
                                }
                                className="px-2.5 py-1 veena-input !rounded-lg text-xs"
                              >
                                {instructors.map((i) => (
                                  <option key={i.id} value={i.id}>
                                    {i.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={b.vehicle?.id ?? ""}
                                onChange={(e) =>
                                  patchBooking(
                                    b.id,
                                    { vehicleId: e.target.value || null },
                                    "Vehicle updated."
                                  )
                                }
                                className="px-2.5 py-1 veena-input !rounded-lg text-xs"
                              >
                                <option value="">Unassigned</option>
                                {vehicles.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.registrationNumber}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-4">
                              <StatusBadge status={b.status} />
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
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
                                className="px-2.5 py-1 veena-btn-secondary text-[11px] font-semibold"
                              >
                                Reschedule
                              </button>
                              {b.status !== "CANCELLED" && b.status !== "COMPLETED" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelTarget(b);
                                    setCancelReason("");
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-red-50 text-[#B83B37] text-[11px] font-semibold"
                                >
                                  Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODULE 4: INSTRUCTOR OPERATIONAL DUTIES */}
          {activeTab === "duties" && (
            <div className="space-y-4">
              {dateScopedDuties.length === 0 ? (
                <EmptyState
                  title="No Instructor Duties Assigned"
                  description="Assign road practice batches, H ground practice, test assistance, or custom duties using Assign Instructor Duty."
                />
              ) : (
                <div className="space-y-3">
                  {dateScopedDuties.map((d) => {
                    const actType = (d.activityType ?? "OTHER_DUTY") as InstructorActivityTypeValue;
                    const title = d.title?.trim() || ACTIVITY_TYPE_META[actType].label;
                    return (
                      <div
                        key={d.id}
                        className="veena-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-mono font-semibold text-[#1E5BB8]">
                              {d.sessionCode}
                            </span>
                            <h3 className="text-sm font-semibold text-[#102B50]">{title}</h3>
                            <StatusBadge status={d.taskStatus} />
                          </div>
                          <p className="text-xs text-[#4E607A]">
                            {getIstDateKey(d.scheduledDate)} • {formatTime12h(d.startTime)}–
                            {formatTime12h(d.endTime)} • Instructor: {d.instructor.user.fullName}
                            {d.vehicle ? ` • ${d.vehicle.registrationNumber}` : ""}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4E607A]">
                            {d.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-[#1E5BB8]" />
                                {d.location}
                              </span>
                            )}
                            <span>
                              {d.dutyStudents.length > 0
                                ? `Students (${d.dutyStudents.length}): ${d.dutyStudents
                                    .map((ds) => ds.student.user.fullName)
                                    .join(", ")}`
                                : "General duty (no students attached)"}
                            </span>
                          </div>
                          {d.notes && (
                            <p className="text-xs text-[#102B50] bg-[#F0F5FC] px-2.5 py-1 rounded-xl inline-block">
                              {d.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            value={d.taskStatus}
                            disabled={actionBusyId === d.id}
                            onChange={(e) =>
                              updateDutyStatus(d.id, e.target.value as DutyTaskStatusValue)
                            }
                            aria-label={`Status for ${title}`}
                            className="px-2.5 py-1.5 veena-input !rounded-xl text-xs font-semibold"
                          >
                            {DUTY_TASK_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDutyId(d.id);
                              setDutyForm({
                                instructorId: d.instructor.id,
                                activityType: actType,
                                title,
                                scheduledDate: getIstDateKey(d.scheduledDate),
                                startTime: d.startTime,
                                endTime: d.endTime,
                                vehicleId: d.vehicle?.id ?? "",
                                location: d.location ?? "",
                                notes: d.notes ?? "",
                                taskStatus: d.taskStatus,
                                studentIds: d.dutyStudents.map((ds) => ds.studentId),
                              });
                              setShowAdd(false);
                              setShowDutyForm(true);
                            }}
                            className="p-2 rounded-xl veena-btn-secondary text-[#102B50]"
                            title="Edit duty"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyId === d.id}
                            onClick={() => deleteDuty(d.id)}
                            className="p-2 rounded-xl bg-red-50 text-[#C84B47]"
                            title="Delete duty"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
