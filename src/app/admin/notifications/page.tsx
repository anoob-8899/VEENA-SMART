"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopNotificationsList = dynamic(() => import("@/components/desktop/admin/DesktopNotificationsList").then((m) => m.DesktopNotificationsList), { ssr: false });
const MobileNotificationsList = dynamic(() => import("@/components/mobile/admin/MobileNotificationsList").then((m) => m.MobileNotificationsList), { ssr: false });

export default function NotificationsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Notifications..."
      renderDesktop={() => <DesktopNotificationsList />}
      renderMobile={() => <MobileNotificationsList />}
    />
  );
}
