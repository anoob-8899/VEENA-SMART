"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopInstructorProfile = dynamic(() => import("@/components/desktop/instructor/DesktopInstructorProfile").then((m) => m.DesktopInstructorProfile), { ssr: false });
const MobileInstructorProfile = dynamic(() => import("@/components/mobile/instructor/MobileInstructorProfile").then((m) => m.MobileInstructorProfile), { ssr: false });

export default function InstructorProfilePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Instructor Profile..."
      renderDesktop={() => <DesktopInstructorProfile />}
      renderMobile={() => <MobileInstructorProfile />}
    />
  );
}
