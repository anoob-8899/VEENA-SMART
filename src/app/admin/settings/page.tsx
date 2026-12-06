"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminSettings } from "@/components/desktop/admin/DesktopAdminSettings";
import { MobileAdminSettings } from "@/components/mobile/admin/MobileAdminSettings";

export default function AdminSettingsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading System Settings..."
      renderDesktop={() => <DesktopAdminSettings />}
      renderMobile={() => <MobileAdminSettings />}
    />
  );
}
