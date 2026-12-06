"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopInstructorAttendance } from "@/components/desktop/instructor/DesktopInstructorAttendance";
import { MobileInstructorAttendance } from "@/components/mobile/instructor/MobileInstructorAttendance";

export default function InstructorAttendancePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading attendance..."
      renderDesktop={() => <DesktopInstructorAttendance />}
      renderMobile={() => <MobileInstructorAttendance />}
    />
  );
}
