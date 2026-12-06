"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopStudentBookings } from "@/components/desktop/student/DesktopStudentBookings";
import { MobileStudentBookings } from "@/components/mobile/student/MobileStudentBookings";

export default function StudentBookingsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading sessions..."
      renderDesktop={() => <DesktopStudentBookings />}
      renderMobile={() => <MobileStudentBookings />}
    />
  );
}
