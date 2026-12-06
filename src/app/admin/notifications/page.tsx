"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopNotificationsList } from "@/components/desktop/admin/DesktopNotificationsList";
import { MobileNotificationsList } from "@/components/mobile/admin/MobileNotificationsList";

export default function NotificationsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Notifications..."
      renderDesktop={() => <DesktopNotificationsList />}
      renderMobile={() => <MobileNotificationsList />}
    />
  );
}
