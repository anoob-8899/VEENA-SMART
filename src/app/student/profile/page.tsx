"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopStudentProfile } from "@/components/desktop/student/DesktopStudentProfile";
import { MobileStudentProfile } from "@/components/mobile/student/MobileStudentProfile";

export default function StudentProfilePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading your profile..."
      renderDesktop={() => <DesktopStudentProfile />}
      renderMobile={() => <MobileStudentProfile />}
    />
  );
}
