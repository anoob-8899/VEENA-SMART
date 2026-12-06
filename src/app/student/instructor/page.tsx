"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopStudentInstructor = dynamic(() => import("@/components/desktop/student/DesktopStudentInstructor").then((m) => m.DesktopStudentInstructor), { ssr: false });
const MobileStudentInstructor = dynamic(() => import("@/components/mobile/student/MobileStudentInstructor").then((m) => m.MobileStudentInstructor), { ssr: false });

export default function StudentInstructorPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading instructor details..."
      renderDesktop={() => <DesktopStudentInstructor />}
      renderMobile={() => <MobileStudentInstructor />}
    />
  );
}
