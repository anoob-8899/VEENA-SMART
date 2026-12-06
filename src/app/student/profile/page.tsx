"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopStudentProfile = dynamic(() => import("@/components/desktop/student/DesktopStudentProfile").then((m) => m.DesktopStudentProfile), { ssr: false });
const MobileStudentProfile = dynamic(() => import("@/components/mobile/student/MobileStudentProfile").then((m) => m.MobileStudentProfile), { ssr: false });

export default function StudentProfilePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading your profile..."
      renderDesktop={() => <DesktopStudentProfile />}
      renderMobile={() => <MobileStudentProfile />}
    />
  );
}
