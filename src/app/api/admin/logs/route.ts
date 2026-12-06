import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireRole(["ADMIN"]);
    const logs = await prisma.auditLog.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { fullName: true, email: true, role: true } } },
    });
    return NextResponse.json({ logs });
  } catch (err) {
    return handleApiError(err);
  }
}
