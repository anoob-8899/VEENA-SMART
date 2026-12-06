"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminAttendance = dynamic(() => import("@/components/desktop/admin/DesktopAdminAttendance").then((m) => m.DesktopAdminAttendance), { ssr: false });
const MobileAdminAttendance = dynamic(() => import("@/components/mobile/admin/MobileAdminAttendance").then((m) => m.MobileAdminAttendance), { ssr: false });

export default function AdminAttendancePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Attendance..."
      renderDesktop={() => <DesktopAdminAttendance />}
      renderMobile={() => <MobileAdminAttendance />}
    />
  );
}
