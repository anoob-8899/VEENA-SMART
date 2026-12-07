"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Bell,
  Calendar,
  Car,
  CreditCard,
  FileText,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "./StatusBadge";
import type { StudentProfileCardData } from "@/lib/portal/student-profile-card";

export interface StudentRecordDetail {
  id: string;
  studentCode: string;
  status: string;
  address?: string | null;
  dateOfBirth?: string | null;
  emergencyContact?: string | null;
  learnerLicenceNumber?: string | null;
  learnerLicenceExpiry?: string | null;
  drivingLicenceNumber?: string | null;
  drivingLicenceExpiry?: string | null;
  twoWheelerTestDate?: string | null;
  fourWheelerTestDate?: string | null;
  drivingTestLocation?: string | null;
  registrationDate: string;
  approvedAt?: string | null;
  approvedById?: string | null;
  approvedByUser?: { fullName: string; email: string } | null;
  rejectedReason?: string | null;
  notes?: string | null;
  user: {
    id?: string;
    fullName: string;
    email: string;
    phone: string;
    avatarUrl?: string | null;
    isActive?: boolean;
    updatedAt?: string;
  };
  course?: {
    id: string;
    name: string;
    code: string;
    vehicleCategory?: string | null;
    feeAmount: number;
    hPracticeSessions: number;
    roadPracticeSessions: number;
  } | null;
  profileCard?: StudentProfileCardData;
  assignedInstructor?: {
    id: string;
    user: { fullName: string };
    vehicles?: Array<{ id: string; registrationNumber: string; makeModel: string; status: string }>;
  } | null;
  bookings: Array<{
    id: string;
    bookingCode: string;
    sessionType: string;
    scheduledDate: string;
    startTime: string;
    endTime: string;
    status: string;
    dailyStatus?: string;
    dailyStatusNote?: string | null;
    cancelledReason?: string | null;
    queuePosition?: number | null;
    vehicle?: { id?: string; registrationNumber: string; makeModel: string; status?: string } | null;
  }>;
  attendanceRecords: Array<{
    id: string;
    date: string;
    status: string;
    acknowledgement?: string | null;
    correctionNote?: string | null;
  }>;
  progressRecords: Array<{
    id: string;
    score: number;
    status: string;
    remarks?: string | null;
    category: { id: string; name: string };
  }>;
  payments?: Array<{
    id: string;
    receiptNumber: string;
    amountPaid: number;
    totalCourseFee: number;
    paymentMethod: string;
    transactionRef?: string | null;
    status: string;
    paymentDate: string;
    isRefund: boolean;
    notes?: string | null;
    recordedBy?: { fullName: string } | null;
  }>;
  discounts?: Array<{
    id: string;
    reason: string;
    discountAmount: number;
    createdAt: string;
    voucher?: { code: string; title: string } | null;
  }>;
  paymentSummary?: {
    courseFee: number;
    amountPaid: number;
    discountAmount: number;
    outstandingBalance: number;
    paymentStatus: string;
  };
  notifications?: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    isRead: boolean;
    createdAt: string;
  }>;
  auditLogs?: Array<{
    id: string;
    action: string;
    details?: string | null;
    createdAt: string;
    actor: { fullName: string; role: string };
  }>;
}

type RecordTab =
  | "progress"
  | "bookings"
  | "h_practice"
  | "road_practice"
  | "completed"
  | "cancelled"
  | "attendance"
  | "payments"
  | "notifications"
  | "activity";

export function StudentRecordView({
  student,
  backHref,
  canViewPayments = false,
  actionSlot,
  paymentActionSlot,
  extraPanel,
}: {
  student: StudentRecordDetail;
  backHref: string;
  canViewPayments?: boolean;
  actionSlot?: React.ReactNode;
  paymentActionSlot?: React.ReactNode;
  extraPanel?: React.ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<RecordTab>("progress");
  const [searchTerm, setSearchTerm] = useState("");

  const initials = student.user.fullName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const avgScore =
    student.progressRecords.length > 0
      ? Math.round(
          student.progressRecords.reduce((acc, r) => acc + r.score, 0) / student.progressRecords.length
        )
      : 0;

  const hCount = student.bookings.filter((b) => b.sessionType === "H_PRACTICE" && b.status === "COMPLETED").length;
  const roadCount = student.bookings.filter((b) => b.sessionType === "ROAD_PRACTICE" && b.status === "COMPLETED").length;
  const basicsCount = student.bookings.filter((b) => b.sessionType === "BASICS" && b.status === "COMPLETED").length;

  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const dayBars = days.map((day, idx) => {
    const dayBookings = student.bookings.filter((b) => {
      const d = new Date(b.scheduledDate).getDay();
      const mapped = d === 0 ? 6 : d - 1;
      return mapped === idx;
    });
    return {
      day,
      h: dayBookings.filter((b) => b.sessionType === "H_PRACTICE").length,
      road: dayBookings.filter((b) => b.sessionType === "ROAD_PRACTICE").length,
      other: dayBookings.filter((b) => b.sessionType === "BASICS" || b.sessionType === "MOCK_TEST").length,
    };
  });

  const filteredProgress = student.progressRecords.filter((p) =>
    p.category.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const upcomingAssignedVehicles = Array.from(
    new Map(
      student.bookings
        .filter((b) => ["PENDING", "CONFIRMED", "WAITING"].includes(b.status) && b.vehicle)
        .map((b) => [b.vehicle!.registrationNumber, b.vehicle!])
    ).values()
  );

  const tabBookings =
    activeTab === "h_practice"
      ? student.bookings.filter((b) => b.sessionType === "H_PRACTICE")
      : activeTab === "road_practice"
        ? student.bookings.filter((b) => b.sessionType === "ROAD_PRACTICE")
        : activeTab === "completed"
          ? student.bookings.filter(
              (b) => b.status !== "CANCELLED" && (b.status === "COMPLETED" || b.dailyStatus === "COMPLETED")
            )
          : activeTab === "cancelled"
            ? student.bookings.filter(
                (b) => b.status === "CANCELLED" || b.dailyStatus === "POSTPONED"
              )
            : student.bookings;

  const showBookingList =
    activeTab === "bookings" ||
    activeTab === "h_practice" ||
    activeTab === "road_practice" ||
    activeTab === "completed" ||
    activeTab === "cancelled";

  const tabs: Array<[RecordTab, string]> = [
    ["progress", "Training Progress"],
    ["bookings", "All Bookings"],
    ["h_practice", "H-Practice"],
    ["road_practice", "Road Practice"],
    ["completed", "Completed"],
    ["cancelled", "Cancelled / Postponed"],
    ["attendance", "Attendance"],
    ...(canViewPayments
      ? ([
          ["payments", "Payments"],
          ["notifications", "Notifications"],
          ["activity", "Admin Activity"],
        ] as Array<[RecordTab, string]>)
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 text-lg font-medium text-[#102B50] hover:text-[#1E5BB8] transition"
          >
            <ArrowLeft className="h-5 w-5" />
            Student Details
          </Link>
          <p className="text-xs text-[#4E607A] mt-0.5">
            Dashboard / Students / {student.studentCode}
          </p>
        </div>
        {actionSlot}
      </div>

      {extraPanel}

      {/* Main 3-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Profile Column */}
        <div className="lg:col-span-4 xl:col-span-3 veena-card overflow-hidden flex flex-col">
          <div className="h-24 bg-gradient-to-r from-[#EDF2FA] via-[#F0F5FC] to-[#E6F0FD]/70 border-b border-white/75" />
          <div className="px-5 pb-5 -mt-12 flex flex-col items-center text-center">
            {student.user.avatarUrl ? (
              <div
                className="h-24 w-24 rounded-full border-4 border-white bg-cover bg-center shadow-sm"
                style={{ backgroundImage: `url(${student.user.avatarUrl})` }}
                aria-label={student.user.fullName}
              />
            ) : (
              <div className="h-24 w-24 rounded-full border-4 border-white bg-[#E6F0FD] text-[#102B50] flex items-center justify-center text-2xl font-semibold shadow-sm">
                {initials}
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold">
                {student.studentCode}
              </span>
              <StatusBadge status={student.status} />
              {student.user.isActive === false && (
                <StatusBadge status="INACTIVE" />
              )}
            </div>
            <h2 className="mt-2 text-lg font-semibold text-[#102B50]">{student.user.fullName}</h2>
            <p className="text-xs text-[#4E607A]">
              Enrolled on {new Date(student.registrationDate).toLocaleDateString()}
            </p>
            {student.approvedAt && (
              <p className="text-[11px] text-[#102B50] mt-0.5">
                Approved {new Date(student.approvedAt).toLocaleDateString()}
                {student.approvedByUser ? ` by ${student.approvedByUser.fullName}` : ""}
              </p>
            )}
            {student.rejectedReason && (
              <p className="text-[11px] text-[#B83B37] mt-1 bg-red-50/90 px-2.5 py-1 rounded-xl border border-red-200/70">
                Rejected: {student.rejectedReason}
              </p>
            )}

            <div className="mt-4 flex items-center gap-2 w-full justify-center">
              <a
                href={`mailto:${student.user.email}`}
                className="p-2.5 veena-btn-secondary text-[#102B50] hover:text-[#1E5BB8]"
                title="Email student"
              >
                <Mail className="h-4 w-4" />
              </a>
              <a
                href={`tel:${student.user.phone}`}
                className="p-2.5 veena-btn-secondary text-[#102B50] hover:text-[#1E5BB8]"
                title="Call student"
              >
                <Phone className="h-4 w-4" />
              </a>
              <div className="flex-1 px-3 py-2 rounded-xl bg-[#E6F0FD]/80 text-[#102B50] text-xs font-semibold flex items-center justify-center gap-1.5 border border-[#1E5BB8]/15">
                <UserCheck className="h-4 w-4 shrink-0" />
                <span className="truncate">{student.assignedInstructor?.user.fullName ?? "Unassigned"}</span>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 border-t border-[#102B50]/[0.06] space-y-3 text-sm">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">Contact & Personal</h3>
            <div className="flex items-start gap-2.5">
              <Mail className="h-4 w-4 text-[#1E5BB8] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] text-[#4E607A]">Email</p>
                <p className="text-xs font-medium text-[#102B50] truncate">{student.user.email}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="h-4 w-4 text-[#1E5BB8] mt-0.5 shrink-0" />
              <div>
                <p className="text-[11px] text-[#4E607A]">Phone Number</p>
                <p className="text-xs font-medium text-[#102B50]">{student.user.phone}</p>
              </div>
            </div>
            {student.emergencyContact && (
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#C48A20] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-[#4E607A]">Emergency Contact</p>
                  <p className="text-xs font-medium text-[#102B50]">{student.emergencyContact}</p>
                </div>
              </div>
            )}
            {student.dateOfBirth && (
              <div className="flex items-start gap-2.5">
                <Calendar className="h-4 w-4 text-[#1E5BB8] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-[#4E607A]">Date of Birth</p>
                  <p className="text-xs font-medium text-[#102B50]">
                    {new Date(student.dateOfBirth).toLocaleDateString()}
                  </p>
                </div>
              </div>
            )}
            <div className="flex items-start gap-2.5">
              <MapPin className="h-4 w-4 text-[#1E5BB8] mt-0.5 shrink-0" />
              <div>
                <p className="text-[11px] text-[#4E607A]">Address</p>
                <p className="text-xs font-medium text-[#102B50]">
                  {student.address || "Not provided"}
                </p>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 border-t border-[#102B50]/[0.06] space-y-2.5 text-xs">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">Licence Details</h3>
            <div>
              <p className="text-[11px] text-[#4E607A]">Learner&apos;s Licence</p>
              <p className="font-medium text-[#102B50]">
                {student.learnerLicenceNumber || "Not recorded"}
                {student.learnerLicenceExpiry
                  ? ` (Exp: ${new Date(student.learnerLicenceExpiry).toLocaleDateString()})`
                  : ""}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#4E607A]">Driving Licence</p>
              <p className="font-medium text-[#102B50]">
                {student.drivingLicenceNumber || "Not recorded"}
                {student.drivingLicenceExpiry
                  ? ` (Exp: ${new Date(student.drivingLicenceExpiry).toLocaleDateString()})`
                  : ""}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#4E607A]">Official Driving Test Dates</p>
              {student.twoWheelerTestDate || student.fourWheelerTestDate ? (
                <div className="space-y-0.5 font-medium text-[#102B50]">
                  {student.twoWheelerTestDate && (
                    <p>
                      2-Wheeler:{" "}
                      {new Date(student.twoWheelerTestDate).toLocaleDateString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  )}
                  {student.fourWheelerTestDate && (
                    <p>
                      4-Wheeler:{" "}
                      {new Date(student.fourWheelerTestDate).toLocaleDateString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  )}
                  {student.drivingTestLocation && (
                    <p className="text-[11px] text-[#4E607A]">
                      Location: {student.drivingTestLocation}
                    </p>
                  )}
                </div>
              ) : (
                <p className="font-medium text-[#4E607A]">Not scheduled</p>
              )}
            </div>
          </div>

          <div className="px-5 py-4 border-t border-[#102B50]/[0.06] space-y-2.5 text-xs mt-auto">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">Course & Vehicle</h3>
            <p className="text-sm font-semibold text-[#102B50]">
              {student.course?.name ?? "No course assigned"}
            </p>
            {upcomingAssignedVehicles.length > 0 ? (
              <div className="space-y-1.5">
                {upcomingAssignedVehicles.map((v) => (
                  <div
                    key={v.registrationNumber}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#F0F5FC]/80 border border-white/80"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Car className="h-3.5 w-3.5 text-[#1E5BB8] shrink-0" />
                      <span className="font-semibold text-[#102B50] truncate">{v.registrationNumber}</span>
                    </div>
                    {v.status && <StatusBadge status={v.status} />}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[#4E607A]">No vehicle assigned to upcoming sessions.</p>
            )}
            {student.notes && (
              <p className="text-xs text-[#4E607A] bg-[#F0F5FC]/80 p-2.5 rounded-xl border border-white/80">
                {student.notes}
              </p>
            )}
          </div>
        </div>

        {/* Right 8/9 Columns */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-5">
          {/* Top 2 Cards: Training Activity + Performance */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Training Activity Card */}
            <div className="veena-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#102B50]">Training Activity</h3>
                  <p className="text-2xl font-light text-[#102B50] mt-1">
                    {student.bookings.filter((b) => b.status === "COMPLETED").length}{" "}
                    <span className="text-sm font-normal text-[#4E607A]">sessions completed</span>
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold">
                  Weekly View
                </span>
              </div>

              <div className="mt-5 grid grid-cols-7 gap-2 items-end h-36">
                {dayBars.map((d) => {
                  const total = d.h + d.road + d.other;
                  const hHeight = Math.min(100, d.h * 28);
                  const rHeight = Math.min(100, d.road * 28);
                  const oHeight = Math.min(100, d.other * 28);
                  return (
                    <div key={d.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <div className="w-full max-w-[28px] flex flex-col-reverse gap-1 items-center">
                        {total === 0 ? (
                          <div className="w-full h-4 rounded-md bg-[#F0F5FC] border border-white/80" />
                        ) : (
                          <>
                            {d.h > 0 && (
                              <div
                                style={{ height: `${Math.max(16, hHeight)}px` }}
                                className="w-full rounded-md bg-[#1E5BB8]"
                                title={`H-Practice: ${d.h}`}
                              />
                            )}
                            {d.road > 0 && (
                              <div
                                style={{ height: `${Math.max(16, rHeight)}px` }}
                                className="w-full rounded-md bg-[#102B50]/75"
                                title={`Road Practice: ${d.road}`}
                              />
                            )}
                            {d.other > 0 && (
                              <div
                                style={{ height: `${Math.max(16, oHeight)}px` }}
                                className="w-full rounded-md bg-[#E6F0FD] border border-[#1E5BB8]/25"
                                title={`Basics/Mock: ${d.other}`}
                              />
                            )}
                          </>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-[#4E607A]">{d.day}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-[#E6F0FD]/70 border border-[#1E5BB8]/15 p-2.5">
                  <p className="text-lg font-semibold text-[#102B50]">{hCount}</p>
                  <p className="text-[11px] text-[#4E607A]">H-Practice</p>
                </div>
                <div className="rounded-xl bg-[#F0F5FC]/85 border border-white/80 p-2.5">
                  <p className="text-lg font-semibold text-[#102B50]">{roadCount}</p>
                  <p className="text-[11px] text-[#4E607A]">Road Practice</p>
                </div>
                <div className="rounded-xl bg-[#F0F5FC]/85 border border-white/80 p-2.5">
                  <p className="text-lg font-semibold text-[#102B50]">{basicsCount}</p>
                  <p className="text-[11px] text-[#4E607A]">Basics & Mock</p>
                </div>
              </div>
            </div>

            {/* Performance Card */}
            <div className="veena-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#102B50]">Performance & Readiness</h3>
                <span className="text-xs text-[#4E607A]">
                  {student.progressRecords.length} categories assessed
                </span>
              </div>

              <div className="my-4 flex items-center gap-6">
                <div className="relative h-28 w-44 flex items-end justify-center">
                  <svg viewBox="0 0 180 100" className="w-full h-full">
                    <path
                      d="M 15 90 A 75 75 0 0 1 165 90"
                      fill="none"
                      stroke="rgba(16, 43, 80, 0.08)"
                      strokeWidth="16"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 15 90 A 75 75 0 0 1 165 90"
                      fill="none"
                      stroke="#1E5BB8"
                      strokeWidth="16"
                      strokeLinecap="round"
                      strokeDasharray="235"
                      strokeDashoffset={235 - (235 * avgScore) / 100}
                    />
                  </svg>
                  <div className="absolute bottom-1 text-center">
                    <p className="text-xs text-[#4E607A]">Readiness</p>
                    <p className="text-2xl font-semibold text-[#102B50]">{avgScore}%</p>
                  </div>
                </div>

                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#4E607A]">Attendance Present</span>
                    <span className="font-semibold text-[#1E5BB8]">
                      {student.attendanceRecords.filter((a) => a.status === "PRESENT").length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#4E607A]">Late Arrivals</span>
                    <span className="font-semibold text-[#C48A20]">
                      {student.attendanceRecords.filter((a) => a.status === "LATE").length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#4E607A]">Upcoming Sessions</span>
                    <span className="font-semibold text-[#102B50]">
                      {student.bookings.filter((b) => ["CONFIRMED", "WAITING", "PENDING"].includes(b.status)).length}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#E6F0FD]/65 border border-[#1E5BB8]/15 p-3 text-xs text-[#102B50]">
                Consistent H-practice and road-driving attendance builds strong RTO test readiness.
              </div>
            </div>
          </div>

          {/* Bottom Tabbed Records Card */}
          <div className="veena-card p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#102B50]/[0.06]">
              <div className="flex flex-wrap items-center gap-1.5">
                {tabs.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                      activeTab === key
                        ? "bg-[#1E5BB8] text-white shadow-xs"
                        : "bg-[#F0F5FC]/80 text-[#4E607A] hover:text-[#102B50] hover:bg-white/80"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {activeTab === "progress" && (
                <input
                  type="search"
                  placeholder="Search skill category..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="px-3 py-1.5 veena-input text-xs"
                />
              )}
            </div>

            <div className="mt-4 space-y-3">
              {activeTab === "progress" &&
                (filteredProgress.length === 0 ? (
                  <p className="text-sm text-[#4E607A] py-6 text-center">
                    No training progress recorded yet.
                  </p>
                ) : (
                  filteredProgress.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-white/55 border border-white/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#102B50]">{item.category.name}</p>
                        {item.remarks && <p className="text-xs text-[#4E607A] mt-0.5">{item.remarks}</p>}
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="w-28 bg-[#102B50]/[0.07] h-2 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#1E5BB8] rounded-full"
                            style={{ width: `${item.score}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-[#102B50] w-10 text-right">
                          {item.score}%
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                    </div>
                  ))
                ))}

              {showBookingList &&
                (tabBookings.length === 0 ? (
                  <p className="text-sm text-[#4E607A] py-6 text-center">
                    No sessions found for this category.
                  </p>
                ) : (
                  tabBookings.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-2xl bg-white/55 border border-white/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                          <Calendar className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[#102B50]">
                            {b.sessionType.replace("_", " ")} ({b.bookingCode})
                          </p>
                          <p className="text-xs text-[#4E607A]">
                            {new Date(b.scheduledDate).toLocaleDateString()} • {b.startTime} - {b.endTime}
                            {b.vehicle ? ` • ${b.vehicle.registrationNumber}` : ""}
                          </p>
                          {(b.dailyStatusNote || b.cancelledReason) && (
                            <p className="text-[11px] text-[#4E607A] mt-0.5">
                              {b.cancelledReason ? `Cancelled: ${b.cancelledReason}` : `Note: ${b.dailyStatusNote}`}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {b.queuePosition && (
                          <span className="text-xs font-semibold text-[#9B6B16] bg-amber-50/90 px-2.5 py-0.5 rounded-full border border-amber-200/70">
                            Queue #{b.queuePosition}
                          </span>
                        )}
                        <StatusBadge status={b.status} />
                        {b.dailyStatus && b.status !== "CANCELLED" && <StatusBadge status={b.dailyStatus} />}
                      </div>
                    </div>
                  ))
                ))}

              {activeTab === "attendance" &&
                (student.attendanceRecords.length === 0 ? (
                  <p className="text-sm text-[#4E607A] py-6 text-center">No attendance records.</p>
                ) : (
                  student.attendanceRecords.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-2xl bg-white/55 border border-white/80 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#102B50]">
                          {new Date(a.date).toLocaleDateString()}
                        </p>
                        {a.correctionNote && (
                          <p className="text-xs text-[#4E607A]">Note: {a.correctionNote}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {a.acknowledgement && (
                          <span className="text-xs text-[#4E607A]">Ack: {a.acknowledgement}</span>
                        )}
                        <StatusBadge status={a.status} />
                      </div>
                    </div>
                  ))
                ))}

              {canViewPayments && activeTab === "payments" && (
                <div className="space-y-4">
                  {student.paymentSummary && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3">
                        <p className="text-[11px] text-[#4E607A]">Course Fee</p>
                        <p className="text-sm font-semibold text-[#102B50]">
                          INR {student.paymentSummary.courseFee.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3">
                        <p className="text-[11px] text-[#4E607A]">Amount Paid</p>
                        <p className="text-sm font-semibold text-[#1E5BB8]">
                          INR {student.paymentSummary.amountPaid.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3">
                        <p className="text-[11px] text-[#4E607A]">Discount</p>
                        <p className="text-sm font-semibold text-[#102B50]">
                          INR {student.paymentSummary.discountAmount.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3">
                        <p className="text-[11px] text-[#4E607A]">Outstanding</p>
                        <p className="text-sm font-semibold text-[#C48A20]">
                          INR {student.paymentSummary.outstandingBalance.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3 flex flex-col justify-between">
                        <p className="text-[11px] text-[#4E607A]">Status</p>
                        <div>
                          <StatusBadge status={student.paymentSummary.paymentStatus} />
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentActionSlot}

                  {!student.payments || student.payments.length === 0 ? (
                    <p className="text-sm text-[#4E607A] py-4 text-center">No payment transactions recorded.</p>
                  ) : (
                    student.payments.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-2xl bg-white/55 border border-white/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                            <CreditCard className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-[#102B50]">
                              {p.receiptNumber} • {p.paymentMethod}
                            </p>
                            <p className="text-xs text-[#4E607A]">
                              {new Date(p.paymentDate).toLocaleDateString()}
                              {p.transactionRef ? ` • Ref: ${p.transactionRef}` : ""}
                              {p.recordedBy ? ` • By ${p.recordedBy.fullName}` : ""}
                            </p>
                            {p.notes && <p className="text-[11px] text-[#4E607A] mt-0.5">{p.notes}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-semibold text-[#102B50]">
                            {p.isRefund ? "-" : ""}INR {p.amountPaid.toLocaleString("en-IN")}
                          </span>
                          <StatusBadge status={p.status} />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {canViewPayments && activeTab === "notifications" && (
                !student.notifications || student.notifications.length === 0 ? (
                  <p className="text-sm text-[#4E607A] py-6 text-center">No notifications sent to this student.</p>
                ) : (
                  student.notifications.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-2xl bg-white/55 border border-white/80 p-3.5 flex items-start gap-3"
                    >
                      <div className="h-8 w-8 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                        <Bell className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#102B50]">{n.title}</p>
                          <span className="text-[11px] text-[#7C8CA3]">
                            {new Date(n.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-[#4E607A] mt-0.5">{n.message}</p>
                      </div>
                    </div>
                  ))
                )
              )}

              {canViewPayments && activeTab === "activity" && (
                !student.auditLogs || student.auditLogs.length === 0 ? (
                  <p className="text-sm text-[#4E607A] py-6 text-center">No administrative activity recorded.</p>
                ) : (
                  student.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-2xl bg-white/55 border border-white/80 p-3.5 flex items-start gap-3"
                    >
                      <div className="h-8 w-8 rounded-xl bg-[#F0F5FC] text-[#1E5BB8] flex items-center justify-center shrink-0">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#102B50]">
                            {log.action.replace(/_/g, " ")}
                          </p>
                          <span className="text-[11px] text-[#7C8CA3]">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-[#4E607A] mt-0.5">
                          By {log.actor.fullName} ({log.actor.role})
                        </p>
                      </div>
                    </div>
                  ))
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
