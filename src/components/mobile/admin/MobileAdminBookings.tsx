"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  Edit3,
  Filter,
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
  MobileBottomSheet,
  MobilePageHeader,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";
import { toDurationMinutes } from "@/lib/portal/format";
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
    student: {
      id: string;
      studentCode: string;
      user: { fullName: string };
    };
  }>;
}

export function MobileAdminBookings() {
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [duties, setDuties] = useState<OperationalDutyRow[]>([]);
  const [hPracticeCapacity, setHPracticeCapacity] = useState(1);
  const [hQueueHistory, setHQueueHistory] = useState<QueueHistoryRow[]>([]);
  const [students, setStudents] = useState<
    Array<{ id: string; studentCode: string; assignedInstructorId?: string | null; user: { fullName: string } }>
  >([]);
  const [instructors, setInstructors] = useState<SelectOption[]>([]);
  const [vehicles, setVehicles] = useState<
    Array<{ id: string; registrationNumber: string; makeModel: string; status: string }>
  >([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<OpsTab>(() => {
    if (typeof window !== "undefined") {
      const st = new URLSearchParams(window.location.search).get("sessionType");
      if (st === "H_PRACTICE") return "h_queue";
      if (st === "ROAD_PRACTICE") return "road_scheduler";
    }
    return "roster";
  });

  const todayIso = getIstDateKey();
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [showAllDates, setShowAllDates] = useState(false);
  const [search, setSearch] = useState("");
  const [practiceFilter, setPracticeFilter] = useState("");
  const [instructorFilter, setInstructorFilter] = useState("");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [dailyStatusFilter, setDailyStatusFilter] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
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

  const [dutySheetOpen, setDutySheetOpen] = useState(false);
  const [editingDutyId, setEditingDutyId] = useState<string | null>(null);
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

  const [noteTarget, setNoteTarget] = useState<BookingRow | null>(null);
  const [noteDailyStatus, setNoteDailyStatus] = useState("SCHEDULED");
  const [noteText, setNoteText] = useState("");

  const [assignTarget, setAssignTarget] = useState<BookingRow | null>(null);
  const [assignForm, setAssignForm] = useState({
    instructorId: "",
    vehicleId: "",
  });

  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRow | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    scheduledDate: todayIso,
    startTime: "08:00",
    endTime: "08:45",
  });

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
      ? ((await sRes.json()) as {
          students: Array<{ id: string; studentCode: string; assignedInstructorId?: string | null; user: { fullName: string } }>;
        }).students
      : [];
    const iList = iRes.ok
      ? ((await iRes.json()) as {
          instructors: Array<{ id: string; user: { fullName: string } }>;
        }).instructors.map((i) => ({ id: i.id, label: i.user.fullName }))
      : [];
    const vList = vRes.ok
      ? ((await vRes.json()) as {
          vehicles: Array<{ id: string; registrationNumber: string; makeModel: string; status: string }>;
        }).vehicles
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
        if (!active) return;
        setBookings(res.bookings);
        setDuties(res.duties);
        setHPracticeCapacity(res.hPracticeCapacity);
        setHQueueHistory(res.hQueueHistory);
        setStudents(res.students);
        setInstructors(res.instructors);
        setVehicles(res.vehicles);
        setError(null);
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
    setBusyId(id);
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
      setBusyId(null);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setBusyId("create");
    try {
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
        setCreateOpen(false);
        setActionSuccess("Training session scheduled.");
        await load();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(d.error || "Could not create booking.");
      }
    } finally {
      setBusyId(null);
    }
  }

  function openNewDutySheet() {
    setEditingDutyId(null);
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
    setDutySheetOpen(true);
  }

  async function handleSaveDuty(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setBusyId(editingDutyId ?? "create-duty");
    try {
      const endpoint = editingDutyId
        ? `/api/practice-sessions/${editingDutyId}`
        : "/api/practice-sessions";
      const res = await fetch(endpoint, {
        method: editingDutyId ? "PATCH" : "POST",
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
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(d.error || "Could not save duty.");
        return;
      }
      setDutySheetOpen(false);
      setActionSuccess(editingDutyId ? "Duty updated." : "Instructor duty assigned.");
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function deleteDuty(dutyId: string) {
    setBusyId(dutyId);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/practice-sessions/${dutyId}`, { method: "DELETE" });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(d.error || "Could not remove duty.");
        return;
      }
      setActionSuccess("Instructor duty removed.");
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function markAttendance(b: BookingRow, status: "PRESENT" | "ABSENT" | "LATE") {
    setActionError(null);
    setActionSuccess(null);
    setBusyId(b.id);
    try {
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
    } finally {
      setBusyId(null);
    }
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

  async function submitAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTarget) return;
    const ok = await patchBooking(
      assignTarget.id,
      {
        instructorId: assignForm.instructorId,
        vehicleId: assignForm.vehicleId || null,
      },
      `Assignment updated for ${assignTarget.bookingCode}.`
    );
    if (ok) setAssignTarget(null);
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
      if (!showAllDates && getIstDateKey(d.scheduledDate) !== selectedDate) return false;
      if (instructorFilter && d.instructor.id !== instructorFilter) return false;
      return true;
    });
  }, [duties, selectedDate, showAllDates, instructorFilter]);

  const rosterSummary = useMemo(() => {
    const active = dateScopedBookings.filter((b) => b.status !== "CANCELLED");
    return {
      totalStudents: new Set(active.map((b) => b.student.id)).size,
      practising: active.filter((b) => b.dailyStatus === "PRACTISING").length,
      waiting: active.filter((b) => b.dailyStatus === "WAITING" || b.status === "WAITING").length,
      completed: active.filter((b) => b.dailyStatus === "COMPLETED" || b.status === "COMPLETED").length,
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

  const activeFilterCount =
    (practiceFilter ? 1 : 0) +
    (instructorFilter ? 1 : 0) +
    (vehicleFilter ? 1 : 0) +
    (dailyStatusFilter ? 1 : 0) +
    (showAllDates ? 1 : 0);

  return (
    <div className="space-y-4">
      <MobilePageHeader
        title="Daily Operations"
        subtitle="Roster, H-queue, road schedule, and attendance."
        action={
          <div className="flex items-center gap-2 w-full">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex-1 min-h-[42px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Session
            </button>
            <button
              type="button"
              onClick={openNewDutySheet}
              className="flex-1 min-h-[42px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="h-4 w-4 text-[#1E5BB8]" />
              Assign Duty
            </button>
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              className="min-h-[42px] px-3 veena-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Filter className="h-3.5 w-3.5 text-[#1E5BB8]" />
              {activeFilterCount > 0 ? `(${activeFilterCount})` : ""}
            </button>
          </div>
        }
      />

      {actionError && (
        <div className="rounded-2xl border border-[#EF4444]/25 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-2xl border border-[#16A34A]/25 bg-[#16A34A]/10 px-3.5 py-2.5 text-xs font-medium text-[#166534]">
          {actionSuccess}
        </div>
      )}

      {/* Search + Date quick strip */}
      <div className="veena-card p-3 space-y-2.5">
        <div className="relative">
          <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, code, booking..."
            className="veena-input w-full pl-9 pr-3 py-2 text-xs min-h-[40px]"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            disabled={showAllDates}
            onChange={(e) => {
              setShowAllDates(false);
              setSelectedDate(e.target.value);
            }}
            className="veena-input flex-1 px-3 py-2 text-xs min-h-[38px]"
          />
          <button
            type="button"
            onClick={() => setShowAllDates((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold min-h-[38px] ${
              showAllDates
                ? "bg-[#1E5BB8] text-white"
                : "bg-white border border-[#102B50]/10 text-[#4E607A]"
            }`}
          >
            All Dates
          </button>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-4 gap-2">
        <div className="veena-card p-2.5 text-center">
          <p className="text-[10px] uppercase tracking-wider text-[#7C8CA3] font-semibold">Students</p>
          <p className="text-lg font-semibold text-[#102B50] mt-0.5">{rosterSummary.totalStudents}</p>
        </div>
        <div className="veena-card p-2.5 text-center">
          <p className="text-[10px] uppercase tracking-wider text-[#7C8CA3] font-semibold">Active</p>
          <p className="text-lg font-semibold text-[#1E5BB8] mt-0.5">{rosterSummary.practising}</p>
        </div>
        <div className="veena-card p-2.5 text-center">
          <p className="text-[10px] uppercase tracking-wider text-[#7C8CA3] font-semibold">Waiting</p>
          <p className="text-lg font-semibold text-[#D97706] mt-0.5">{rosterSummary.waiting}</p>
        </div>
        <div className="veena-card p-2.5 text-center">
          <p className="text-[10px] uppercase tracking-wider text-[#7C8CA3] font-semibold">Done</p>
          <p className="text-lg font-semibold text-[#16A34A] mt-0.5">{rosterSummary.completed}</p>
        </div>
      </div>

      <MobilePillTabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { key: "roster", label: "Roster", count: filteredRoster.length },
          { key: "h_queue", label: "H-Queue", count: hPracticeActive.length + hPracticeWaiting.length },
          { key: "road_scheduler", label: "Road", count: roadBookings.length },
          { key: "duties", label: "Duties", count: dateScopedDuties.length },
        ]}
      />

      {loading ? (
        <LoadingState label="Loading operations..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : activeTab === "roster" ? (
        filteredRoster.length === 0 ? (
          <EmptyState title="No Sessions" description="Adjust date or search filters." />
        ) : (
          <div className="space-y-3">
            {filteredRoster.map((b) => (
              <div key={b.id} className="veena-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-semibold text-[#1E5BB8]">
                        {b.bookingCode}
                      </span>
                      <StatusBadge status={b.dailyStatus} />
                      <StatusBadge status={b.status} />
                    </div>
                    <h3 className="text-sm font-semibold text-[#102B50] mt-1 truncate">
                      {b.student.user.fullName}{" "}
                      <span className="text-xs font-normal text-[#7C8CA3]">
                        ({b.student.studentCode})
                      </span>
                    </h3>
                    <p className="text-xs text-[#4E607A] mt-0.5">
                      {b.sessionType.replace("_", " ")} • {b.scheduledDate.slice(0, 10)} •{" "}
                      {b.startTime}–{b.endTime} ({toDurationMinutes(b.startTime, b.endTime)}m)
                    </p>
                    <p className="text-xs text-[#4E607A] mt-0.5">
                      Instructor: {b.instructor.user.fullName}
                      {b.vehicle ? ` • ${b.vehicle.registrationNumber}` : ""}
                    </p>
                  </div>
                </div>

                {b.dailyStatusNote && (
                  <p className="rounded-xl bg-white/75 border border-white/90 px-3 py-2 text-xs text-[#4E607A]">
                    Note: {b.dailyStatusNote}
                  </p>
                )}

                {b.attendance && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#7C8CA3]">Attendance:</span>
                    <StatusBadge status={b.attendance.status} />
                  </div>
                )}

                {/* Quick attendance row */}
                {b.status !== "CANCELLED" && !b.attendance && (
                  <div className="flex items-center gap-1.5">
                    {(["PRESENT", "LATE", "ABSENT"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => markAttendance(b, st)}
                        className="flex-1 min-h-[36px] rounded-xl bg-white/85 border border-[#102B50]/10 text-[11px] font-semibold text-[#102B50]"
                      >
                        Mark {st[0] + st.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                )}

                {/* Primary session actions */}
                {b.status !== "CANCELLED" && (
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#102B50]/[0.06]">
                    <button
                      type="button"
                      onClick={() => {
                        setNoteTarget(b);
                        setNoteDailyStatus(b.dailyStatus);
                        setNoteText(b.dailyStatusNote ?? "");
                      }}
                      className="min-h-[38px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      Status &amp; Note
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAssignTarget(b);
                        setAssignForm({
                          instructorId: b.instructor.id,
                          vehicleId: b.vehicle?.id ?? "",
                        });
                      }}
                      className="min-h-[38px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <UserCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      Assign Crew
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
                      className="min-h-[38px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCancelTarget(b);
                        setCancelReason("");
                      }}
                      className="min-h-[38px] rounded-full border border-[#EF4444]/25 bg-[#EF4444]/5 text-[#B91C1C] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : activeTab === "h_queue" ? (
        <div className="space-y-4">
          <div className="veena-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
                Single-Track Status (Cap: {hPracticeCapacity})
              </p>
              <StatusBadge status={hPracticePractising ? "PRACTISING" : "WAITING"} />
            </div>
            {hPracticePractising ? (
              <div className="rounded-xl bg-[#E6F0FD]/70 p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#102B50]">
                    On Track: {hPracticePractising.student.user.fullName}
                  </p>
                  <p className="text-[11px] text-[#4E607A]">
                    {hPracticePractising.startTime}–{hPracticePractising.endTime} •{" "}
                    {hPracticePractising.instructor.user.fullName}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === hPracticePractising.id}
                  onClick={() =>
                    patchBooking(
                      hPracticePractising.id,
                      { dailyStatus: "COMPLETED", status: "COMPLETED" },
                      "H-track session completed."
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-semibold shrink-0 inline-flex items-center gap-1"
                >
                  <Check className="h-3.5 w-3.5" />
                  Finish
                </button>
              </div>
            ) : (
              <p className="text-xs text-[#4E607A]">Track currently free.</p>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
              Active / Waiting H-Practice ({hPracticeActive.length + hPracticeWaiting.length})
            </h3>
            {hPracticeActive.length === 0 && hPracticeWaiting.length === 0 ? (
              <EmptyState title="H-Queue Empty" description="No H-practice sessions for this date." />
            ) : (
              [...hPracticeActive, ...hPracticeWaiting].map((b) => (
                <div key={b.id} className="veena-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#1E5BB8]">
                          {b.bookingCode}
                        </span>
                        {b.queuePosition != null && (
                          <span className="text-[11px] font-semibold text-[#D97706]">
                            Queue #{b.queuePosition}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#102B50] mt-0.5">
                        {b.student.user.fullName}
                      </p>
                      <p className="text-xs text-[#4E607A]">
                        {b.startTime}–{b.endTime} • {b.instructor.user.fullName}
                      </p>
                    </div>
                    <StatusBadge status={b.dailyStatus} />
                  </div>
                  <div className="flex items-center gap-2">
                    {b.status === "WAITING" ? (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() =>
                          patchBooking(
                            b.id,
                            { action: "CALL_NEXT" },
                            `Called ${b.student.user.fullName} from H-queue.`
                          )
                        }
                        className="flex-1 min-h-[38px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Call Next
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() =>
                          patchBooking(
                            b.id,
                            {
                              dailyStatus:
                                b.dailyStatus === "PRACTISING" ? "COMPLETED" : "PRACTISING",
                              status: b.dailyStatus === "PRACTISING" ? "COMPLETED" : undefined,
                            },
                            "Track status updated."
                          )
                        }
                        className="flex-1 min-h-[38px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        {b.dailyStatus === "PRACTISING" ? "Mark Done" : "Start Track"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() =>
                        patchBooking(
                          b.id,
                          { dailyStatus: "POSTPONED" },
                          "Session marked postponed."
                        )
                      }
                      className="min-h-[38px] px-3 veena-btn-secondary text-xs font-semibold"
                    >
                      Postpone
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {hQueueHistory.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
                Recent Queue Log ({hQueueHistory.length})
              </h3>
              {hQueueHistory.slice(0, 6).map((q) => (
                <div key={q.id} className="veena-card p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#102B50]">
                      #{q.position} {q.student.user.fullName}
                    </p>
                    <p className="text-[#4E607A]">
                      {q.booking.bookingCode} • {q.scheduledDate.slice(0, 10)} {q.startTime}
                    </p>
                  </div>
                  <StatusBadge status={q.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "duties" ? (
        dateScopedDuties.length === 0 ? (
          <EmptyState
            title="No Duties Assigned"
            description="Assign instructor operational duties using the Assign Duty button."
          />
        ) : (
          <div className="space-y-3">
            {dateScopedDuties.map((d) => {
              const actType = (d.activityType ?? "OTHER_DUTY") as InstructorActivityTypeValue;
              const title = d.title?.trim() || ACTIVITY_TYPE_META[actType].label;
              return (
                <div key={d.id} className="veena-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-[#1E5BB8]">
                        {d.sessionCode}
                      </span>
                      <h3 className="text-sm font-semibold text-[#102B50] truncate">{title}</h3>
                      <p className="text-xs text-[#4E607A]">
                        {getIstDateKey(d.scheduledDate)} • {formatTime12h(d.startTime)}–
                        {formatTime12h(d.endTime)}
                      </p>
                      <p className="text-xs text-[#4E607A]">
                        Instructor: {d.instructor.user.fullName}
                        {d.location ? ` • ${d.location}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={d.taskStatus} />
                  </div>
                  {d.dutyStudents.length > 0 && (
                    <p className="text-xs text-[#102B50] bg-[#F0F5FC] px-3 py-1.5 rounded-xl">
                      Students ({d.dutyStudents.length}):{" "}
                      {d.dutyStudents.map((ds) => ds.student.user.fullName).join(", ")}
                    </p>
                  )}
                  <div className="flex items-center gap-2 pt-1 border-t border-[#102B50]/[0.06]">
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
                        setDutySheetOpen(true);
                      }}
                      className="flex-1 min-h-[38px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      Edit Duty
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => deleteDuty(d.id)}
                      className="min-h-[38px] px-3 rounded-xl bg-red-50 text-[#C84B47] text-xs font-semibold inline-flex items-center justify-center"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : roadBookings.length === 0 ? (
        <EmptyState title="No Road Sessions" description="No road practice bookings for this date." />
      ) : (
        <div className="space-y-3">
          {roadBookings.map((b) => (
            <div key={b.id} className="veena-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-[#1E5BB8]">
                    {b.bookingCode}
                  </span>
                  <h3 className="text-sm font-semibold text-[#102B50] mt-0.5">
                    {b.student.user.fullName}
                  </h3>
                  <p className="text-xs text-[#4E607A]">
                    <Calendar className="h-3.5 w-3.5 inline mr-1 text-[#1E5BB8]" />
                    {b.scheduledDate.slice(0, 10)} • {b.startTime}–{b.endTime}
                  </p>
                  <p className="text-xs text-[#4E607A] mt-0.5">
                    Instructor: {b.instructor.user.fullName} • Vehicle:{" "}
                    {b.vehicle ? `${b.vehicle.registrationNumber} (${b.vehicle.makeModel})` : "Unassigned"}
                  </p>
                </div>
                <StatusBadge status={b.dailyStatus} />
              </div>

              {b.status !== "CANCELLED" && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAssignTarget(b);
                      setAssignForm({
                        instructorId: b.instructor.id,
                        vehicleId: b.vehicle?.id ?? "",
                      });
                    }}
                    className="min-h-[38px] veena-btn-primary text-xs font-semibold"
                  >
                    Assign Instructor / Car
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNoteTarget(b);
                      setNoteDailyStatus(b.dailyStatus);
                      setNoteText(b.dailyStatusNote ?? "");
                    }}
                    className="min-h-[38px] veena-btn-secondary text-xs font-semibold"
                  >
                    Update Status
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Filter Sheet */}
      <MobileBottomSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter Sessions"
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setPracticeFilter("");
                setInstructorFilter("");
                setVehicleFilter("");
                setDailyStatusFilter("");
                setShowAllDates(false);
                setFilterOpen(false);
              }}
              className="flex-1 min-h-[42px] veena-btn-secondary text-xs font-semibold"
            >
              Reset All
            </button>
            <button
              type="button"
              onClick={() => setFilterOpen(false)}
              className="flex-1 min-h-[42px] veena-btn-primary text-xs font-semibold"
            >
              Apply
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Session Type</label>
            <select
              value={practiceFilter}
              onChange={(e) => setPracticeFilter(e.target.value)}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">All Types</option>
              <option value="H_PRACTICE">H-Practice</option>
              <option value="ROAD_PRACTICE">Road Practice</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Daily Status</label>
            <select
              value={dailyStatusFilter}
              onChange={(e) => setDailyStatusFilter(e.target.value)}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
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
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Instructor</label>
            <select
              value={instructorFilter}
              onChange={(e) => setInstructorFilter(e.target.value)}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">All Instructors</option>
              {instructors.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Vehicle</label>
            <select
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">All Vehicles</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNumber} — {v.makeModel}
                </option>
              ))}
            </select>
          </div>
        </div>
      </MobileBottomSheet>

      {/* Create Session Sheet */}
      <MobileBottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Schedule Training Session"
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Student</label>
            <select
              required
              value={form.studentId}
              onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">Select student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user.fullName} ({s.studentCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Instructor</label>
            <select
              required
              value={form.instructorId}
              onChange={(e) => setForm({ ...form, instructorId: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">Select instructor...</option>
              {instructors.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Vehicle (optional)</label>
            <select
              value={form.vehicleId}
              onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">Auto / Unassigned</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNumber} — {v.makeModel}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Session Type</label>
              <select
                value={form.sessionType}
                onChange={(e) => setForm({ ...form, sessionType: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              >
                <option value="H_PRACTICE">H-Practice</option>
                <option value="ROAD_PRACTICE">Road Practice</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Date</label>
              <input
                type="date"
                required
                value={form.scheduledDate}
                onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Start</label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">End</label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Location (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Changanassery Ground"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <button
            type="submit"
            disabled={busyId === "create"}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            {busyId === "create" ? "Scheduling..." : "Create Booking"}
          </button>
        </form>
      </MobileBottomSheet>

      {/* Assign / Edit Instructor Duty Sheet */}
      <MobileBottomSheet
        open={dutySheetOpen}
        onClose={() => setDutySheetOpen(false)}
        title={editingDutyId ? "Edit Instructor Duty" : "Assign Instructor Duty"}
      >
        <form onSubmit={handleSaveDuty} className="space-y-3">
          {actionError && (
            <div className="rounded-xl border border-[#EF4444]/25 bg-[#EF4444]/10 px-3 py-2 text-xs font-medium text-[#991B1B]">
              {actionError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Instructor</label>
            <select
              required
              value={dutyForm.instructorId}
              onChange={(e) => setDutyForm({ ...dutyForm, instructorId: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">Select instructor...</option>
              {instructors.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Activity Type</label>
            <select
              required
              value={dutyForm.activityType}
              onChange={(e) => {
                const nextType = e.target.value as InstructorActivityTypeValue;
                const prevDefault = ACTIVITY_TYPE_META[dutyForm.activityType].label;
                const shouldSync = !dutyForm.title.trim() || dutyForm.title === prevDefault;
                setDutyForm({
                  ...dutyForm,
                  activityType: nextType,
                  title: shouldSync ? ACTIVITY_TYPE_META[nextType].label : dutyForm.title,
                });
              }}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Activity Name</label>
            <input
              type="text"
              required
              value={dutyForm.title}
              onChange={(e) => setDutyForm({ ...dutyForm, title: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Date</label>
              <input
                type="date"
                required
                value={dutyForm.scheduledDate}
                onChange={(e) => setDutyForm({ ...dutyForm, scheduledDate: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Status</label>
              <select
                value={dutyForm.taskStatus}
                onChange={(e) =>
                  setDutyForm({ ...dutyForm, taskStatus: e.target.value as DutyTaskStatusValue })
                }
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              >
                {DUTY_TASK_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Start</label>
              <input
                type="time"
                required
                value={dutyForm.startTime}
                onChange={(e) => setDutyForm({ ...dutyForm, startTime: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">End</label>
              <input
                type="time"
                required
                value={dutyForm.endTime}
                onChange={(e) => setDutyForm({ ...dutyForm, endTime: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Location (optional)
            </label>
            <div className="relative">
              <MapPin className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Driving ground or RTO location"
                value={dutyForm.location}
                onChange={(e) => setDutyForm({ ...dutyForm, location: e.target.value })}
                className="veena-input w-full pl-9 pr-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="text-xs font-semibold text-[#102B50]">
                Students ({dutyForm.studentIds.length} selected)
              </label>
              <div className="flex items-center gap-1.5">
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
                    className="px-2 py-1 rounded-lg bg-[#E6F0FD] text-[#102B50] text-[10px] font-semibold"
                  >
                    Select Assigned
                  </button>
                )}
                {dutyForm.studentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDutyForm((prev) => ({ ...prev, studentIds: [] }))}
                    className="px-2 py-1 rounded-lg bg-white border border-[#102B50]/10 text-[#4E607A] text-[10px] font-semibold"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1.5 p-2 rounded-2xl bg-[#F0F5FC] border border-white">
              {students.map((s) => {
                const checked = dutyForm.studentIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-white/80 text-xs text-[#102B50]"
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
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Additional Instructions
            </label>
            <textarea
              rows={2}
              value={dutyForm.notes}
              onChange={(e) => setDutyForm({ ...dutyForm, notes: e.target.value })}
              placeholder="Optional instructions..."
              className="veena-input w-full px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busyId === (editingDutyId ?? "create-duty")}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            {editingDutyId ? "Save Duty Changes" : "Assign Duty"}
          </button>
        </form>
      </MobileBottomSheet>

      {/* Status & Note Sheet */}
      <MobileBottomSheet
        open={Boolean(noteTarget)}
        onClose={() => setNoteTarget(null)}
        title="Session Status & Note"
        subtitle={noteTarget ? `${noteTarget.bookingCode} — ${noteTarget.student.user.fullName}` : undefined}
      >
        <form onSubmit={submitNote} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Daily Status</label>
            <select
              value={noteDailyStatus}
              onChange={(e) => setNoteDailyStatus(e.target.value)}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="SCHEDULED">Scheduled</option>
              <option value="CALLED">Called</option>
              <option value="WAITING">Waiting</option>
              <option value="PRACTISING">Practising</option>
              <option value="COMPLETED">Completed</option>
              <option value="POSTPONED">Postponed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Session Note</label>
            <textarea
              rows={3}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Optional note visible for this session..."
              className="veena-input w-full px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={Boolean(noteTarget && busyId === noteTarget.id)}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            Save Status
          </button>
        </form>
      </MobileBottomSheet>

      {/* Assign Instructor & Vehicle Sheet */}
      <MobileBottomSheet
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title="Assign Instructor & Vehicle"
        subtitle={assignTarget ? `${assignTarget.bookingCode} — ${assignTarget.student.user.fullName}` : undefined}
      >
        <form onSubmit={submitAssign} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Instructor</label>
            <select
              required
              value={assignForm.instructorId}
              onChange={(e) => setAssignForm({ ...assignForm, instructorId: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              {instructors.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Vehicle</label>
            <select
              value={assignForm.vehicleId}
              onChange={(e) => setAssignForm({ ...assignForm, vehicleId: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">Unassigned</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNumber} — {v.makeModel}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={Boolean(assignTarget && busyId === assignTarget.id)}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            Update Assignment
          </button>
        </form>
      </MobileBottomSheet>

      {/* Reschedule Sheet */}
      <MobileBottomSheet
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Session"
        subtitle={
          rescheduleTarget ? `${rescheduleTarget.bookingCode} — ${rescheduleTarget.student.user.fullName}` : undefined
        }
      >
        <form onSubmit={submitReschedule} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">New Date</label>
            <input
              type="date"
              required
              value={rescheduleForm.scheduledDate}
              onChange={(e) => setRescheduleForm({ ...rescheduleForm, scheduledDate: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Start Time</label>
              <input
                type="time"
                required
                value={rescheduleForm.startTime}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, startTime: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">End Time</label>
              <input
                type="time"
                required
                value={rescheduleForm.endTime}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, endTime: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={Boolean(rescheduleTarget && busyId === rescheduleTarget.id)}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            Confirm Reschedule
          </button>
        </form>
      </MobileBottomSheet>

      {/* Cancel Sheet */}
      <MobileBottomSheet
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Session"
        subtitle={cancelTarget ? `${cancelTarget.bookingCode} — ${cancelTarget.student.user.fullName}` : undefined}
      >
        <form onSubmit={submitCancel} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Cancellation Reason</label>
            <textarea
              rows={3}
              required
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason for cancelling this session..."
              className="veena-input w-full px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={Boolean(cancelTarget && busyId === cancelTarget.id)}
            className="w-full min-h-[44px] rounded-full bg-[#DC2626] text-white text-xs font-semibold"
          >
            Cancel Booking
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
