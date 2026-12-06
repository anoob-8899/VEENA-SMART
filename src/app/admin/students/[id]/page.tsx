"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminStudentDetail } from "@/components/desktop/admin/DesktopAdminStudentDetail";
import { MobileAdminStudentDetail } from "@/components/mobile/admin/MobileAdminStudentDetail";

export default function AdminStudentDetailPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Student Profile..."
      renderDesktop={() => <DesktopAdminStudentDetail />}
      renderMobile={() => <MobileAdminStudentDetail />}
    />
  );
}
