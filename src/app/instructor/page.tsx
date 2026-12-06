"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopInstructorDashboard } from "@/components/desktop/instructor/DesktopInstructorDashboard";
import { MobileInstructorDashboard } from "@/components/mobile/instructor/MobileInstructorDashboard";

export default function InstructorDashboardPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Instructor Dashboard..."
      renderDesktop={() => <DesktopInstructorDashboard />}
      renderMobile={() => <MobileInstructorDashboard />}
    />
  );
}
