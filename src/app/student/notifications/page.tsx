"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopStudentNotifications = dynamic(() => import("@/components/desktop/student/DesktopStudentNotifications").then((m) => m.DesktopStudentNotifications), { ssr: false });
const MobileStudentNotifications = dynamic(() => import("@/components/mobile/student/MobileStudentNotifications").then((m) => m.MobileStudentNotifications), { ssr: false });

export default function StudentNotificationsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading notifications..."
      renderDesktop={() => <DesktopStudentNotifications />}
      renderMobile={() => <MobileStudentNotifications />}
    />
  );
}
