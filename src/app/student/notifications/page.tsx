"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopStudentNotifications } from "@/components/desktop/student/DesktopStudentNotifications";
import { MobileStudentNotifications } from "@/components/mobile/student/MobileStudentNotifications";

export default function StudentNotificationsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading notifications..."
      renderDesktop={() => <DesktopStudentNotifications />}
      renderMobile={() => <MobileStudentNotifications />}
    />
  );
}
