"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopInstructorSchedule = dynamic(() => import("@/components/desktop/instructor/DesktopInstructorSchedule").then((m) => m.DesktopInstructorSchedule), { ssr: false });
const MobileInstructorSchedule = dynamic(() => import("@/components/mobile/instructor/MobileInstructorSchedule").then((m) => m.MobileInstructorSchedule), { ssr: false });

export default function InstructorSchedulePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading your schedule..."
      renderDesktop={() => <DesktopInstructorSchedule />}
      renderMobile={() => <MobileInstructorSchedule />}
    />
  );
}
