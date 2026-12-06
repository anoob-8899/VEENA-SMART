"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopInstructorSchedule } from "@/components/desktop/instructor/DesktopInstructorSchedule";
import { MobileInstructorSchedule } from "@/components/mobile/instructor/MobileInstructorSchedule";

export default function InstructorSchedulePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading your schedule..."
      renderDesktop={() => <DesktopInstructorSchedule />}
      renderMobile={() => <MobileInstructorSchedule />}
    />
  );
}
