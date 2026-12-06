"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopInstructorStudentDetail = dynamic(() => import("@/components/desktop/instructor/DesktopInstructorStudentDetail").then((m) => m.DesktopInstructorStudentDetail), { ssr: false });
const MobileInstructorStudentDetail = dynamic(() => import("@/components/mobile/instructor/MobileInstructorStudentDetail").then((m) => m.MobileInstructorStudentDetail), { ssr: false });

export default function InstructorStudentDetailPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading student record..."
      renderDesktop={() => <DesktopInstructorStudentDetail />}
      renderMobile={() => <MobileInstructorStudentDetail />}
    />
  );
}
