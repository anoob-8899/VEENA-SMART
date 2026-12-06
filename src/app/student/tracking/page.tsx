"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopStudentTracking = dynamic(() => import("@/components/desktop/student/DesktopStudentTracking").then((m) => m.DesktopStudentTracking), { ssr: false });
const MobileStudentTracking = dynamic(() => import("@/components/mobile/student/MobileStudentTracking").then((m) => m.MobileStudentTracking), { ssr: false });

export default function StudentTrackingPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Checking assigned vehicle GPS..."
      renderDesktop={() => <DesktopStudentTracking />}
      renderMobile={() => <MobileStudentTracking />}
    />
  );
}
