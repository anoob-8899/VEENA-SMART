import { NextResponse } from "next/server";
import { getVerifiedSession, revokeCurrentSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST() {
  try {
    const { session } = await getVerifiedSession().catch(() => ({ session: null }));
    await revokeCurrentSession();
    if (session) {
      await recordAuditLog({
        actorId: session.userId,
        actorRole: session.role as "ADMIN" | "INSTRUCTOR" | "STUDENT",
        action: "USER_LOGOUT",
        entityType: "UserSession",
        entityId: session.sessionId,
      }).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  } catch {
    await revokeCurrentSession().catch(() => {});
    return NextResponse.json({ ok: true });
  }
}
