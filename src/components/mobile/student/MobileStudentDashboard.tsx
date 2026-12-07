"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  Car,
  CreditCard,
  Edit3,
  MapPin,
  Radio,
  UserCheck,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobilePageHeader,
  MobilePhotoManager,
} from "@/components/mobile/MobilePrimitives";
import { StudentProfileModal } from "@/components/mobile/StudentProfileModal";
import { StudentMiniProfileCard } from "@/components/profile/StudentMiniProfileCard";
import { computeStudentPaymentSummary } from "@/lib/portal/payments";
import {
  buildStudentProfileCardData,
  type StudentProfileCardData,
} from "@/lib/portal/student-profile-card";

interface StudentDashboardData {
  student: {
    id: string;
    studentCode: string;
    status: string;
    approvedAt?: string | null;
    address?: string | null;
    emergencyContact?: string | null;
    twoWheelerTestDate?: string | null;
    fourWheelerTestDate?: string | null;
    registrationDate: string;
    user: { fullName: string; email: string; phone: string; avatarUrl?: string | null };
    course?: {
      name: string;
      vehicleCategory?: string | null;
      feeAmount: number;
      hPracticeSessions: number;
      roadPracticeSessions: number;
    } | null;
    profileCard?: StudentProfileCardData;
    assignedInstructor?: {
      id: string;
      user: { fullName: string; phone: string };
      vehicles: Array<{ id: string; registrationNumber: string; makeModel: string; status: string }>;
    } | null;
    bookings: Array<{
      id: string;
      bookingCode: string;
      sessionType: string;
      scheduledDate: string;
      startTime: string;
      endTime: string;
      status: string;
      dailyStatus: string;
      dailyStatusNote?: string | null;
      queuePosition?: number | null;
      practiceType?: { defaultDurationMinutes: number } | null;
      instructor: { user: { fullName: string } };
      vehicle?: { registrationNumber: string; makeModel: string; status: string } | null;
    }>;
    progressRecords: Array<{ score: number }>;
    payments: Array<{ amountPaid: number; isRefund: boolean; status: string }>;
    discounts: Array<{ discountAmount: number }>;
  };
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    isRead: boolean;
    createdAt: string;
  }>;
  paymentConfig?: {
    defaultRegistrationFee: number;
  };
}

export function MobileStudentDashboard() {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quickEditOpen, setQuickEditOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    const res = await fetch("/api/student/dashboard?scope=summary");
    if (!res.ok) throw new Error("Failed to load student dashboard.");
    return (await res.json()) as StudentDashboardData;
  }, []);

  const applyData = useCallback((json: StudentDashboardData) => {
    setData(json);
    setPhone(json.student.user.phone ?? "");
    setEmergencyContact(json.student.emergencyContact ?? "");
    setAddress(json.student.address ?? "");
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      applyData(await fetchDashboard());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [applyData, fetchDashboard]);

  useEffect(() => {
    let cancelled = false;
    fetchDashboard()
      .then((json) => {
        if (!cancelled) applyData(json);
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
  }, [applyData, fetchDashboard]);

  async function saveQuickContact(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/student/dashboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          emergencyContact: emergencyContact || null,
          address: address || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSaveError(json.error ?? "Unable to update contact details.");
        return;
      }
      setQuickEditOpen(false);
      applyData(await fetchDashboard());
    } catch {
      setSaveError("Network error while updating profile.");
    } finally {
      setSaving(false);
    }
  }

  const profileCardData = useMemo<StudentProfileCardData | null>(() => {
    if (!data?.student) return null;
    const stu = data.student;
    if (stu.profileCard) {
      return {
        ...stu.profileCard,
        fullName: stu.user.fullName,
        avatarUrl: stu.user.avatarUrl ?? null,
        location: stu.address?.trim() || stu.profileCard.location,
      };
    }
    return buildStudentProfileCardData({
      id: stu.id,
      fullName: stu.user.fullName,
      avatarUrl: stu.user.avatarUrl,
      address: stu.address,
      course: stu.course,
      bookings: stu.bookings,
      twoWheelerTestDate: stu.twoWheelerTestDate,
      fourWheelerTestDate: stu.fourWheelerTestDate,
    });
  }, [data]);

  if (loading) return <LoadingState label="Loading your mobile portal..." />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const { student, notifications, paymentConfig } = data;
  const isApproved = ["APPROVED", "ACTIVE", "COMPLETED"].includes(student.status);

  const upcoming = student.bookings.filter((b) =>
    ["CONFIRMED", "WAITING", "PENDING"].includes(b.status)
  );
  const completed = student.bookings.filter((b) => b.status === "COMPLETED");
  const nextSession = upcoming[0];
  const todayIso = new Date().toISOString().slice(0, 10);
  const todaySession = student.bookings.find(
    (b) => b.scheduledDate.slice(0, 10) === todayIso && b.status !== "CANCELLED"
  );

  const avgProgress =
    student.progressRecords.length > 0
      ? Math.round(
          student.progressRecords.reduce((a, b) => a + b.score, 0) /
            student.progressRecords.length
        )
      : 0;

  const baseFee = student.course?.feeAmount ?? paymentConfig?.defaultRegistrationFee ?? 12500;
  const paySummary = computeStudentPaymentSummary(baseFee, student.payments, student.discounts);
  const assignedVehicle = nextSession?.vehicle ?? student.assignedInstructor?.vehicles?.[0] ?? null;
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-4" data-testid="mobile-student-dashboard">
      <MobilePageHeader
        title={`Hi, ${student.user.fullName.split(" ")[0]}`}
        subtitle={`${student.studentCode} • ${student.course?.name ?? "Course pending"}`}
        badge={<StatusBadge status={student.status} />}
      />

      {/* Universal Mini Profile Card + Quick Edit & ID Card Actions */}
      <StudentMiniProfileCard
        student={{
          ...student,
          profileCard: profileCardData ?? undefined,
        }}
        profileHref="/student/profile"
        testId="mobile-student-dashboard-mini-profile"
        footerSlot={
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              data-testid="student-profile-bar-trigger"
              className="min-h-[42px] px-3 veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
              ID Card Preview
            </button>
            <button
              type="button"
              onClick={() => setQuickEditOpen(true)}
              className="min-h-[42px] px-3 veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Quick Edit
            </button>
          </div>
        }
      />

      {!isApproved && (
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/85 p-4 flex items-start gap-2.5 text-xs">
          <AlertTriangle className="h-4 w-4 text-[#C48A20] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#102B50]">Approval Status: {student.status}</p>
            <p className="text-[#4E607A] mt-0.5">
              Bookings and tracking unlock automatically once verified by the office.
            </p>
          </div>
        </div>
      )}

      {/* Quick Action 2x2 Grid */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href={isApproved ? "/student/bookings" : "/student/profile"}
          className="veena-card p-3.5 flex items-center gap-2.5"
        >
          <span className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
            <CalendarCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#102B50]">Sessions</p>
            <p className="text-[11px] text-[#4E607A] truncate">{upcoming.length} upcoming</p>
          </div>
        </Link>

        <Link
          href="/student/profile"
          className="veena-card p-3.5 flex items-center gap-2.5"
        >
          <span className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
            <UserCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#102B50]">Profile &amp; Docs</p>
            <p className="text-[11px] text-[#4E607A] truncate">Photo &amp; Licences</p>
          </div>
        </Link>

        <Link
          href="/student/tracking"
          className="veena-card p-3.5 flex items-center gap-2.5"
        >
          <span className="h-9 w-9 rounded-xl bg-[#F0F5FC] text-[#1E5BB8] flex items-center justify-center shrink-0">
            <MapPin className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#102B50]">Track Vehicle</p>
            <p className="text-[11px] text-[#4E607A] truncate">
              {assignedVehicle ? assignedVehicle.registrationNumber : "View map"}
            </p>
          </div>
        </Link>

        <Link
          href="/student/payments"
          className="veena-card p-3.5 flex items-center gap-2.5"
        >
          <span className="h-9 w-9 rounded-xl bg-[#F0F5FC] text-[#1E5BB8] flex items-center justify-center shrink-0">
            <CreditCard className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#102B50]">Payments</p>
            <p className="text-[11px] text-[#4E607A] truncate">
              Due ₹{paySummary.outstandingBalance.toLocaleString("en-IN")}
            </p>
          </div>
        </Link>
      </div>

      {/* Today's Live Status */}
      {isApproved && (
        <div className="veena-card p-4 space-y-2 border-[#1E5BB8]/20">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-[#1E5BB8]" />
              <span className="text-xs font-semibold text-[#102B50]">Today&apos;s Session</span>
            </div>
            {todaySession ? (
              <StatusBadge status={todaySession.dailyStatus} />
            ) : (
              <span className="text-[11px] text-[#4E607A]">None today</span>
            )}
          </div>
          {todaySession ? (
            <div className="text-xs text-[#4E607A] space-y-1">
              <p className="font-medium text-[#102B50]">
                {todaySession.sessionType.replace("_", " ")} • {todaySession.startTime}–
                {todaySession.endTime}
              </p>
              <p>
                Instructor: {todaySession.instructor.user.fullName}
                {todaySession.vehicle ? ` • ${todaySession.vehicle.registrationNumber}` : ""}
              </p>
            </div>
          ) : (
            <Link
              href="/student/bookings"
              className="inline-block text-xs font-semibold text-[#1E5BB8]"
            >
              Request an H-Practice or Road slot →
            </Link>
          )}
        </div>
      )}

      {/* Progress & Vehicle Snapshot */}
      <div className="grid grid-cols-2 gap-3">
        <div className="veena-card p-4 space-y-2">
          <p className="text-[11px] text-[#4E607A] font-medium">Readiness</p>
          <p className="text-2xl font-light text-[#102B50]">{avgProgress}%</p>
          <div className="h-1.5 rounded-full bg-[#102B50]/10 overflow-hidden">
            <div className="h-full bg-[#1E5BB8]" style={{ width: `${avgProgress}%` }} />
          </div>
          <p className="text-[11px] text-[#4E607A]">{completed.length} completed</p>
        </div>

        <div className="veena-card p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[#4E607A] font-medium">Instructor</p>
            <Car className="h-3.5 w-3.5 text-[#1E5BB8]" />
          </div>
          <p className="text-xs font-semibold text-[#102B50] truncate">
            {student.assignedInstructor?.user.fullName ?? "Pending"}
          </p>
          <Link href="/student/instructor" className="text-[11px] font-semibold text-[#1E5BB8] block">
            Profile &amp; Reviews →
          </Link>
        </div>
      </div>

      {/* Upcoming Sessions */}
      <div className="veena-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#102B50]">
            Upcoming Sessions ({upcoming.length})
          </h2>
          <Link href="/student/bookings" className="text-xs font-semibold text-[#1E5BB8]">
            Manage →
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="text-xs text-[#4E607A]">No upcoming sessions scheduled.</p>
        ) : (
          <div className="space-y-2.5">
            {upcoming.slice(0, 3).map((b) => (
              <div
                key={b.id}
                className="rounded-2xl bg-[#F0F5FC]/85 border border-white p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#102B50]">
                    {b.sessionType.replace("_", " ")} ({b.bookingCode})
                  </span>
                  <StatusBadge status={b.status} />
                </div>
                <p className="text-[11px] text-[#4E607A]">
                  {new Date(b.scheduledDate).toLocaleDateString()} • {b.startTime}–{b.endTime}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Notifications */}
      <div className="veena-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#1E5BB8]" />
            <h2 className="text-sm font-semibold text-[#102B50]">Notifications</h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#1E5BB8] text-white text-[10px] font-semibold">
                {unreadCount}
              </span>
            )}
          </div>
          <Link href="/student/notifications" className="text-xs font-semibold text-[#1E5BB8]">
            View all →
          </Link>
        </div>
        {notifications.length === 0 ? (
          <p className="text-xs text-[#4E607A]">No notifications yet.</p>
        ) : (
          <div className="space-y-2">
            {notifications.slice(0, 3).map((n) => (
              <div
                key={n.id}
                className={`text-xs border-l-2 pl-2.5 ${
                  n.isRead ? "border-[#102B50]/15 opacity-75" : "border-[#1E5BB8]"
                }`}
              >
                <p className="font-semibold text-[#102B50]">{n.title}</p>
                <p className="text-[11px] text-[#4E607A] line-clamp-2">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mobile-Only Quick Edit Profile & Photo Sheet */}
      <MobileBottomSheet
        open={quickEditOpen}
        onClose={() => setQuickEditOpen(false)}
        title="Quick Edit Profile & Photo"
        subtitle={student.studentCode}
      >
        <MobilePhotoManager
          role="student"
          fullName={student.user.fullName}
          avatarUrl={student.user.avatarUrl}
          onChanged={(nextUrl) => {
            setData((prev) =>
              prev
                ? { ...prev, student: { ...prev.student, user: { ...prev.student.user, avatarUrl: nextUrl } } }
                : prev
            );
          }}
        />

        <form onSubmit={saveQuickContact} className="veena-card p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
            Contact &amp; Address
          </h3>
          {saveError && (
            <div className="rounded-xl bg-red-50/90 border border-red-200 px-3 py-2 text-xs font-semibold text-[#B83B37]">
              {saveError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Phone Number</label>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Emergency Contact
            </label>
            <input
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Address</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[42px] veena-btn-primary text-xs font-semibold disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Contact"}
            </button>
            <Link
              href="/student/profile"
              onClick={() => setQuickEditOpen(false)}
              className="min-h-[42px] px-3.5 inline-flex items-center veena-btn-secondary text-xs font-semibold"
            >
              Full Profile &amp; Docs
            </Link>
          </div>
        </form>
      </MobileBottomSheet>

      <StudentProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        profile={profileCardData}
      />
    </div>
  );
}
