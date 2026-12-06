"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopInstructorProfile } from "@/components/desktop/instructor/DesktopInstructorProfile";
import { MobileInstructorProfile } from "@/components/mobile/instructor/MobileInstructorProfile";

export default function InstructorProfilePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Instructor Profile..."
      renderDesktop={() => <DesktopInstructorProfile />}
      renderMobile={() => <MobileInstructorProfile />}
    />
  );
}
