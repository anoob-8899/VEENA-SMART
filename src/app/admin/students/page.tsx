"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminStudents } from "@/components/desktop/admin/DesktopAdminStudents";
import { MobileAdminStudents } from "@/components/mobile/admin/MobileAdminStudents";

export default function AdminStudentsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Students..."
      renderDesktop={() => <DesktopAdminStudents />}
      renderMobile={() => <MobileAdminStudents />}
    />
  );
}
