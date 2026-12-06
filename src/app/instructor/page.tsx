"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopInstructorDashboard = dynamic(() => import("@/components/desktop/instructor/DesktopInstructorDashboard").then((m) => m.DesktopInstructorDashboard), { ssr: false });
const MobileInstructorDashboard = dynamic(() => import("@/components/mobile/instructor/MobileInstructorDashboard").then((m) => m.MobileInstructorDashboard), { ssr: false });

export default function InstructorDashboardPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Instructor Dashboard..."
      renderDesktop={() => <DesktopInstructorDashboard />}
      renderMobile={() => <MobileInstructorDashboard />}
    />
  );
}
