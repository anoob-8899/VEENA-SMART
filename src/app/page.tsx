import { redirect } from "next/navigation";
import { ROLE_HOME } from "@/lib/auth";
import { getCachedVerifiedSession } from "@/lib/page-auth";
import { WelcomeClient } from "@/components/welcome/WelcomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { session } = await getCachedVerifiedSession();
  if (session) {
    redirect(ROLE_HOME[session.role]);
  }

  return <WelcomeClient />;
}
