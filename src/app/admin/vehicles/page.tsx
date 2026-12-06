"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminVehicles } from "@/components/desktop/admin/DesktopAdminVehicles";
import { MobileAdminVehicles } from "@/components/mobile/admin/MobileAdminVehicles";

export default function AdminVehiclesPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Fleet..."
      renderDesktop={() => <DesktopAdminVehicles />}
      renderMobile={() => <MobileAdminVehicles />}
    />
  );
}
