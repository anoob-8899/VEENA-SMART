import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { getVerifiedSession, ROLE_HOME, type VerifiedSession } from "./auth";

export const getCachedVerifiedSession = cache(async () => {
  return getVerifiedSession();
});

export async function requirePageRole(allowedRole: Role): Promise<VerifiedSession> {
  const { session, hasCookie } = await getCachedVerifiedSession();
  if (!session) {
    redirect(hasCookie ? "/login?expired=1" : "/login");
  }
  if (session.role !== allowedRole) {
    redirect(ROLE_HOME[session.role]);
  }
  return session;
}
