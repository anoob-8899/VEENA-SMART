"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopStudentDashboard } from "@/components/desktop/student/DesktopStudentDashboard";
import { MobileStudentDashboard } from "@/components/mobile/student/MobileStudentDashboard";

export default function StudentDashboardPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading your student portal..."
      renderDesktop={() => <DesktopStudentDashboard />}
      renderMobile={() => <MobileStudentDashboard />}
    />
  );
}
