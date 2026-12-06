"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopInstructorStudents } from "@/components/desktop/instructor/DesktopInstructorStudents";
import { MobileInstructorStudents } from "@/components/mobile/instructor/MobileInstructorStudents";

export default function InstructorStudentsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading assigned students..."
      renderDesktop={() => <DesktopInstructorStudents />}
      renderMobile={() => <MobileInstructorStudents />}
    />
  );
}
