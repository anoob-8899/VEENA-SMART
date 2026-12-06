"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminReviews } from "@/components/desktop/admin/DesktopAdminReviews";
import { MobileAdminReviews } from "@/components/mobile/admin/MobileAdminReviews";

export default function AdminReviewsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Reviews..."
      renderDesktop={() => <DesktopAdminReviews />}
      renderMobile={() => <MobileAdminReviews />}
    />
  );
}
