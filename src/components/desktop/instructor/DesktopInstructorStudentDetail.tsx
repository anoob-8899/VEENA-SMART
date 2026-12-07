"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { StudentRecordView, type StudentRecordDetail } from "@/components/ui/StudentRecordView";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface CategoryConfig {
  id: string;
  name: string;
}

export function DesktopInstructorStudentDetail() {
  const params = useParams<{ id: string }>();
  const [student, setStudent] = useState<StudentRecordDetail | null>(null);
  const [categories, setCategories] = useState<CategoryConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progressForm, setProgressForm] = useState({
    categoryId: "",
    score: 75,
    status: "IN_PROGRESS",
    remarks: "",
  });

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
            setProgressForm((prev) => (prev.categoryId ? prev : { ...prev, categoryId: cats[0].id }));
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
      setProgressForm((p) => ({ ...p, remarks: "" }));
      load();
    }
  }

  if (loading) return <LoadingState />;
  if (error || !student) return <ErrorState message={error ?? "Student not found"} onRetry={load} />;

  return (
    <div className="space-y-6">
      {/* Security: Instructors cannot view payment records */}
      <StudentRecordView
        student={student}
        backHref="/instructor/students"
        canViewPayments={false}
        actionSlot={
          <Link
            href={`/instructor/attendance?studentId=${encodeURIComponent(student.id)}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 veena-btn-primary text-xs font-semibold"
          >
            <ClipboardCheck className="h-4 w-4" />
            Attendance Card
          </Link>
        }
      />

      <form onSubmit={submitProgress} className="veena-card p-6 space-y-4">
        <h3 className="text-base font-medium text-[#102B50]">Record Training Progress & Remarks</h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            required
            value={progressForm.categoryId}
            onChange={(e) => setProgressForm({ ...progressForm, categoryId: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            max={100}
            value={progressForm.score}
            onChange={(e) => setProgressForm({ ...progressForm, score: Number(e.target.value) })}
            className="px-3 py-2 veena-input text-sm"
            placeholder="Score (0-100)"
          />
          <select
            value={progressForm.status}
            onChange={(e) => setProgressForm({ ...progressForm, status: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          >
            <option value="NOT_STARTED">Not Started</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
          </select>
          <input
            placeholder="Instructor remarks..."
            value={progressForm.remarks}
            onChange={(e) => setProgressForm({ ...progressForm, remarks: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 veena-btn-primary text-xs font-semibold"
        >
          Save Skill Progress
        </button>
      </form>
    </div>
  );
}
