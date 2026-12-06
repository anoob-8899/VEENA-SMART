"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopStudentPayments } from "@/components/desktop/student/DesktopStudentPayments";
import { MobileStudentPayments } from "@/components/mobile/student/MobileStudentPayments";

export default function StudentPaymentsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading payment summary..."
      renderDesktop={() => <DesktopStudentPayments />}
      renderMobile={() => <MobileStudentPayments />}
    />
  );
}
