"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";

const DesktopStudentAttendance = dynamic(
  () =>
    import("@/components/desktop/student/DesktopStudentAttendance").then(
      (m) => m.DesktopStudentAttendance
    ),
  { ssr: false }
);

const MobileStudentAttendance = dynamic(
  () =>
    import("@/components/mobile/student/MobileStudentAttendance").then(
      (m) => m.MobileStudentAttendance
    ),
  { ssr: false }
);

export default function StudentAttendancePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading attendance card..."
      renderDesktop={() => <DesktopStudentAttendance />}
      renderMobile={() => <MobileStudentAttendance />}
    />
  );
}
