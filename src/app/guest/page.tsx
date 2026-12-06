import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { GuestPortalClient } from "./GuestPortalClient";

export const dynamic = "force-dynamic";

export default function GuestPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 w-full">
        <GuestPortalClient />
      </main>
      <PublicFooter />
    </div>
  );
}
