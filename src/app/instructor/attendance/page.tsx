"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopInstructorAttendance = dynamic(() => import("@/components/desktop/instructor/DesktopInstructorAttendance").then((m) => m.DesktopInstructorAttendance), { ssr: false });
const MobileInstructorAttendance = dynamic(() => import("@/components/mobile/instructor/MobileInstructorAttendance").then((m) => m.MobileInstructorAttendance), { ssr: false });

export default function InstructorAttendancePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading attendance..."
      renderDesktop={() => <DesktopInstructorAttendance />}
      renderMobile={() => <MobileInstructorAttendance />}
    />
  );
}
