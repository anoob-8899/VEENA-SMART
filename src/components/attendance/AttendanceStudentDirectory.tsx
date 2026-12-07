"use client";

import { Award } from "lucide-react";
import { StudentMiniProfileCard } from "@/components/profile/StudentMiniProfileCard";
import type { AttendanceCardDirectoryItem } from "@/lib/portal/attendance";

interface AttendanceStudentDirectoryProps {
  students: AttendanceCardDirectoryItem[];
  onSelectStudent: (studentId: string) => void;
  showInstructorBadge?: boolean;
}

export function AttendanceStudentDirectory({
  students,
  onSelectStudent,
  showInstructorBadge = false,
}: AttendanceStudentDirectoryProps) {
  return (
    <div
      className="space-y-4 max-w-[840px]"
      data-testid="attendance-student-directory"
    >
      {students.map((stu) => {
        const {
          completedClasses,
          remainingClasses,
          totalAllocatedClasses,
          completionPercentage,
        } = stu.profileCard;
        const isCompleted =
          totalAllocatedClasses > 0 && remainingClasses === 0;

        return (
          <StudentMiniProfileCard
            key={stu.id}
            student={stu}
            onViewProfile={() => onSelectStudent(stu.id)}
            viewProfileLabel="Open Card"
            testId={`attendance-directory-card-${stu.id}`}
            topBadge={
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full bg-[#E6F0FD] border border-[#CFE1FB] text-[11px] font-bold text-[#102B50]">
                  {stu.studentCode}
                </span>
                {showInstructorBadge && stu.assignedInstructor && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#D6E6FB] text-[11px] font-medium text-[#4E607A]">
                    Instructor: {stu.assignedInstructor.user.fullName}
                  </span>
                )}
                {isCompleted && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EAF9F1] border border-[#9EE0BC] text-[11px] font-semibold text-[#157A3B]">
                    <Award className="h-3 w-3" />
                    Course Completed
                  </span>
                )}
              </div>
            }
            footerSlot={
              <div className="rounded-2xl bg-white/85 border border-[#D6E6FB] px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center justify-between sm:justify-start gap-2 text-xs">
                  <span className="font-semibold text-[#102B50]">
                    Attendance Progress
                  </span>
                  <span className="text-[#4E607A] tabular-nums">
                    {completedClasses} / {totalAllocatedClasses} classes (
                    {completionPercentage}%)
                  </span>
                </div>
                <div className="flex items-center gap-2.5 flex-1 sm:max-w-[260px]">
                  <div className="flex-1 h-2 rounded-full bg-[#E3EAF4] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        isCompleted ? "bg-[#157A3B]" : "bg-[#1E5BB8]"
                      }`}
                      style={{ width: `${completionPercentage}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-[#102B50] tabular-nums w-9 text-right">
                    {completionPercentage}%
                  </span>
                </div>
              </div>
            }
          />
        );
      })}
    </div>
  );
}
