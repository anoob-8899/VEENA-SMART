import { redirect } from "next/navigation";
import { ROLE_HOME } from "@/lib/auth";
import { getCachedVerifiedSession } from "@/lib/page-auth";
import { LoginClient } from "./LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  const { session } = await getCachedVerifiedSession();
  if (session) {
    redirect(ROLE_HOME[session.role]);
  }

  const params = await searchParams;
  const sessionExpired = params.expired === "1";

  return <LoginClient sessionExpired={sessionExpired} />;
}
