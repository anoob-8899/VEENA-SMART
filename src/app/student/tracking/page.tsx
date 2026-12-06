"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopStudentTracking } from "@/components/desktop/student/DesktopStudentTracking";
import { MobileStudentTracking } from "@/components/mobile/student/MobileStudentTracking";

export default function StudentTrackingPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Checking assigned vehicle GPS..."
      renderDesktop={() => <DesktopStudentTracking />}
      renderMobile={() => <MobileStudentTracking />}
    />
  );
}
