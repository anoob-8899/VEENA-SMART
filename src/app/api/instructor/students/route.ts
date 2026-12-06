import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: Request) {
  try {
    const session = await requireRole(["INSTRUCTOR"]);
    const inst = await prisma.instructorProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (!inst) {
      return NextResponse.json({ students: [] });
    }

    const url = new URL(req.url);
    const search = url.searchParams.get("search")?.trim() ?? "";

    const students = await prisma.studentProfile.findMany({
      where: {
        assignedInstructorId: inst.id,
        ...(search
          ? {
              OR: [
                { studentCode: { contains: search, mode: "insensitive" } },
                { user: { fullName: { contains: search, mode: "insensitive" } } },
                { user: { phone: { contains: search, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        studentCode: true,
        status: true,
        registrationDate: true,
        learnerLicenceNumber: true,
        drivingLicenceNumber: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            isActive: true,
          },
        },
        course: {
          select: {
            id: true,
            name: true,
            code: true,
            hPracticeSessions: true,
            roadPracticeSessions: true,
          },
        },
      },
      orderBy: { registrationDate: "desc" },
    });

    return NextResponse.json({ students });
  } catch (err) {
    return handleApiError(err);
  }
}
