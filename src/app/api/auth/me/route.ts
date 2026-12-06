import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        avatarUrl: true,
        isActive: true,
        studentProfile: {
          select: {
            id: true,
            studentCode: true,
            status: true,
            courseId: true,
            assignedInstructorId: true,
          },
        },
        instructorProfile: {
          select: {
            id: true,
            instructorCode: true,
            isAvailable: true,
          },
        },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    return NextResponse.json({ user });
  } catch {
    return NextResponse.json({ user: null, error: "Session verification unavailable." }, { status: 503 });
  }
}
