"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopInstructorStudents = dynamic(() => import("@/components/desktop/instructor/DesktopInstructorStudents").then((m) => m.DesktopInstructorStudents), { ssr: false });
const MobileInstructorStudents = dynamic(() => import("@/components/mobile/instructor/MobileInstructorStudents").then((m) => m.MobileInstructorStudents), { ssr: false });

export default function InstructorStudentsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading assigned students..."
      renderDesktop={() => <DesktopInstructorStudents />}
      renderMobile={() => <MobileInstructorStudents />}
    />
  );
}
