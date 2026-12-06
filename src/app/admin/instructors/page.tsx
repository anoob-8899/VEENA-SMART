"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminInstructors } from "@/components/desktop/admin/DesktopAdminInstructors";
import { MobileAdminInstructors } from "@/components/mobile/admin/MobileAdminInstructors";

export default function AdminInstructorsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Instructors..."
      renderDesktop={() => <DesktopAdminInstructors />}
      renderMobile={() => <MobileAdminInstructors />}
    />
  );
}
