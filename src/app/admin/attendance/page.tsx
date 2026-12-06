"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminAttendance } from "@/components/desktop/admin/DesktopAdminAttendance";
import { MobileAdminAttendance } from "@/components/mobile/admin/MobileAdminAttendance";

export default function AdminAttendancePage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Attendance..."
      renderDesktop={() => <DesktopAdminAttendance />}
      renderMobile={() => <MobileAdminAttendance />}
    />
  );
}
