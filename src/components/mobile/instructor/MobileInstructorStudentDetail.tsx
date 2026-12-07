"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Award, ClipboardCheck, Phone } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { StudentRecordDetail } from "@/components/ui/StudentRecordView";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobileDocumentManager,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";
import { StudentProfileModal } from "@/components/mobile/StudentProfileModal";
import {
  buildStudentProfileCardData,
  type StudentProfileCardData,
} from "@/lib/portal/student-profile-card";

interface CategoryConfig {
  id: string;
  name: string;
}

type TabKey = "progress" | "sessions" | "attendance" | "documents";

export function MobileInstructorStudentDetail() {
  const params = useParams<{ id: string }>();
  const [student, setStudent] = useState<StudentRecordDetail | null>(null);
  const [categories, setCategories] = useState<CategoryConfig[]>([]);
  const [tab, setTab] = useState<TabKey>("progress");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [progressSheetOpen, setProgressSheetOpen] = useState(false);
  const [progressForm, setProgressForm] = useState({
    categoryId: "",
    score: 75,
    status: "IN_PROGRESS",
    remarks: "",
  });
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const fetchStudentDetail = useCallback(async () => {
    const [sRes, pRes] = await Promise.all([
      fetch(`/api/instructor/students/${params.id}`),
      fetch(`/api/progress?studentId=${params.id}`),
    ]);
    if (!sRes.ok) throw new Error("Unable to load assigned student record.");
    const stu = ((await sRes.json()) as { student: StudentRecordDetail }).student;
    const cats = pRes.ok ? ((await pRes.json()) as { categories: CategoryConfig[] }).categories : null;
    return { stu, cats };
  }, [params.id]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { stu, cats } = await fetchStudentDetail();
      setStudent(stu);
      if (cats) {
        setCategories(cats);
        if (cats[0]) {
          setProgressForm((prev) => (prev.categoryId ? prev : { ...prev, categoryId: cats[0].id }));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchStudentDetail]);

  useEffect(() => {
    let active = true;
    fetchStudentDetail()
      .then(({ stu, cats }) => {
        if (!active) return;
        setStudent(stu);
        if (cats) {
          setCategories(cats);
          if (cats[0]) {
            setProgressForm((prev) =>
              prev.categoryId ? prev : { ...prev, categoryId: cats[0].id }
            );
          }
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
  }, [fetchStudentDetail]);

  async function submitProgress(e: React.FormEvent) {
    e.preventDefault();
    setSavingProgress(true);
    setProgressMsg(null);
    try {
      const res = await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: params.id,
          categoryId: progressForm.categoryId,
          score: Number(progressForm.score),
          status: progressForm.status,
          remarks: progressForm.remarks,
        }),
      });
      if (res.ok) {
        setProgressSheetOpen(false);
        setProgressForm((p) => ({ ...p, remarks: "" }));
        setProgressMsg("Skill progress updated.");
        await load();
      }
    } finally {
      setSavingProgress(false);
    }
  }

  const profileCardData = useMemo<StudentProfileCardData | null>(() => {
    if (!student) return null;
    if (student.profileCard) return student.profileCard;
    return buildStudentProfileCardData({
      id: student.id,
      fullName: student.user.fullName,
      avatarUrl: student.user.avatarUrl,
      address: student.address,
      course: student.course,
      bookings: student.bookings,
      twoWheelerTestDate: student.twoWheelerTestDate,
      fourWheelerTestDate: student.fourWheelerTestDate,
    });
  }, [student]);

  if (loading) return <LoadingState label="Loading student record..." />;
  if (error || !student) return <ErrorState message={error ?? "Student not found"} onRetry={load} />;

  return (
    <div className="space-y-4" data-testid="mobile-instructor-student-detail">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/instructor/students"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#102B50]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Students
        </Link>
        <StatusBadge status={student.status} />
      </div>

      {/* Student Header Card (No payment data exposed) */}
      <div className="veena-panel p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            data-testid="instructor-detail-profile-bar-trigger"
            aria-label={`View expanded profile for ${student.user.fullName}`}
            className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-2xl transition active:scale-[0.99]"
          >
            <div className="h-11 w-11 rounded-2xl bg-[#E6F0FD] border border-[#1E5BB8]/20 flex items-center justify-center overflow-hidden shrink-0">
              {student.user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={student.user.avatarUrl}
                  alt={student.user.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-sm font-semibold text-[#102B50]">
                  {student.user.fullName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#1E5BB8]">{student.studentCode}</p>
              <h1 className="text-lg font-semibold text-[#102B50] truncate">
                {student.user.fullName}
              </h1>
              <p className="text-xs text-[#4E607A] truncate">
                {student.course?.name ?? "Course pending"}
              </p>
            </div>
          </button>
          <a
            href={`tel:${student.user.phone}`}
            className="h-10 w-10 rounded-xl veena-btn-secondary flex items-center justify-center shrink-0"
            aria-label="Call student"
          >
            <Phone className="h-4 w-4 text-[#1E5BB8]" />
          </a>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setProgressSheetOpen(true)}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 veena-btn-primary text-xs font-semibold px-3"
          >
            <Award className="h-4 w-4 shrink-0" />
            Skill Progress
          </button>
          <Link
            href={`/instructor/attendance?studentId=${encodeURIComponent(student.id)}`}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 veena-btn-secondary text-xs font-semibold text-[#1E5BB8] px-3"
          >
            <ClipboardCheck className="h-4 w-4 shrink-0" />
            Attendance Card
          </Link>
        </div>
      </div>

      {progressMsg && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-3.5 py-2.5 text-xs font-semibold text-[#102B50]">
          {progressMsg}
        </div>
      )}

      <MobilePillTabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "progress", label: "Skill Progress", count: student.progressRecords.length },
          { key: "documents", label: "Licence Docs" },
          { key: "sessions", label: "Sessions", count: student.bookings.length },
          { key: "attendance", label: "Attendance", count: student.attendanceRecords.length },
        ]}
      />

      {tab === "progress" && (
        <div className="space-y-2.5">
          {student.progressRecords.length === 0 ? (
            <p className="text-xs text-[#4E607A] py-4 text-center">
              No training progress recorded yet.
            </p>
          ) : (
            student.progressRecords.map((item) => (
              <div key={item.id} className="veena-card p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#102B50]">{item.category.name}</p>
                  <StatusBadge status={item.status} />
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 bg-[#102B50]/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1E5BB8] rounded-full"
                      style={{ width: `${item.score}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-[#102B50] w-9 text-right">
                    {item.score}%
                  </span>
                </div>
                {item.remarks && <p className="text-[11px] text-[#4E607A]">{item.remarks}</p>}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "documents" && (
        <MobileDocumentManager
          allowedCategories={["LEARNER_LICENCE", "DRIVING_LICENCE", "OTHER"]}
          studentId={params.id}
          readOnly={true}
          title="Student Licence Documents (Read-Only)"
        />
      )}

      {tab === "sessions" && (
        <div className="space-y-2.5">
          {student.bookings.map((b) => (
            <div key={b.id} className="veena-card p-3.5 flex items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-[#102B50]">
                  {b.sessionType.replace("_", " ")} ({b.bookingCode})
                </p>
                <p className="text-[11px] text-[#4E607A]">
                  {new Date(b.scheduledDate).toLocaleDateString()} • {b.startTime}–{b.endTime}
                </p>
              </div>
              <StatusBadge status={b.status} />
            </div>
          ))}
        </div>
      )}

      {tab === "attendance" && (
        <div className="space-y-2.5">
          {student.attendanceRecords.map((a) => (
            <div key={a.id} className="veena-card p-3.5 flex items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-[#102B50]">
                  {new Date(a.date).toLocaleDateString()}
                </p>
                {a.correctionNote && (
                  <p className="text-[11px] text-[#4E607A]">Note: {a.correctionNote}</p>
                )}
              </div>
              <StatusBadge status={a.status} />
            </div>
          ))}
        </div>
      )}

      <MobileBottomSheet
        open={progressSheetOpen}
        onClose={() => setProgressSheetOpen(false)}
        title="Update Skill Progress"
        subtitle={student.user.fullName}
      >
        <form onSubmit={submitProgress} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Skill Category
            </label>
            <select
              required
              value={progressForm.categoryId}
              onChange={(e) => setProgressForm({ ...progressForm, categoryId: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-[#102B50]">Readiness Score</label>
              <span className="text-xs font-semibold text-[#1E5BB8]">{progressForm.score}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={progressForm.score}
              onChange={(e) =>
                setProgressForm({ ...progressForm, score: Number(e.target.value) })
              }
              className="w-full accent-[#1E5BB8]"
            />
            <div className="grid grid-cols-4 gap-1.5 mt-2">
              {[25, 50, 75, 100].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setProgressForm({ ...progressForm, score: val })}
                  className="py-1.5 rounded-lg veena-btn-secondary text-[11px] font-semibold"
                >
                  {val}%
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Status</label>
            <select
              value={progressForm.status}
              onChange={(e) => setProgressForm({ ...progressForm, status: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="NOT_STARTED">Not Started</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Remarks</label>
            <textarea
              rows={3}
              placeholder="Instructor remarks..."
              value={progressForm.remarks}
              onChange={(e) => setProgressForm({ ...progressForm, remarks: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingProgress}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {savingProgress ? "Saving..." : "Save Skill Progress"}
          </button>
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
