"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopStudentDashboard = dynamic(() => import("@/components/desktop/student/DesktopStudentDashboard").then((m) => m.DesktopStudentDashboard), { ssr: false });
const MobileStudentDashboard = dynamic(() => import("@/components/mobile/student/MobileStudentDashboard").then((m) => m.MobileStudentDashboard), { ssr: false });

export default function StudentDashboardPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading your student portal..."
      renderDesktop={() => <DesktopStudentDashboard />}
      renderMobile={() => <MobileStudentDashboard />}
    />
  );
}
