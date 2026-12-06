"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopInstructorStudentDetail } from "@/components/desktop/instructor/DesktopInstructorStudentDetail";
import { MobileInstructorStudentDetail } from "@/components/mobile/instructor/MobileInstructorStudentDetail";

export default function InstructorStudentDetailPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading student record..."
      renderDesktop={() => <DesktopInstructorStudentDetail />}
      renderMobile={() => <MobileInstructorStudentDetail />}
    />
  );
}
