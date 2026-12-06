"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopStudentInstructor } from "@/components/desktop/student/DesktopStudentInstructor";
import { MobileStudentInstructor } from "@/components/mobile/student/MobileStudentInstructor";

export default function StudentInstructorPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading instructor details..."
      renderDesktop={() => <DesktopStudentInstructor />}
      renderMobile={() => <MobileStudentInstructor />}
    />
  );
}
