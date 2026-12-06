"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminSettings = dynamic(() => import("@/components/desktop/admin/DesktopAdminSettings").then((m) => m.DesktopAdminSettings), { ssr: false });
const MobileAdminSettings = dynamic(() => import("@/components/mobile/admin/MobileAdminSettings").then((m) => m.MobileAdminSettings), { ssr: false });

export default function AdminSettingsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading System Settings..."
      renderDesktop={() => <DesktopAdminSettings />}
      renderMobile={() => <MobileAdminSettings />}
    />
  );
}
