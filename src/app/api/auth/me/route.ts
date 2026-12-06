import { NextResponse } from "next/server";
import { clearSessionCookie, getVerifiedSession } from "@/lib/auth";

export async function GET() {
  try {
    const { session, hasCookie } = await getVerifiedSession({
      includeAvatar: true,
      includeAssignedInstructor: true,
    });
    if (!session) {
      if (hasCookie) {
        await clearSessionCookie();
      }
      return NextResponse.json({ user: null }, { status: 401 });
    }

    return NextResponse.json({
      user: {
        id: session.userId,
        userCode:
          session.userCode ??
          session.studentProfile?.studentCode ??
          session.instructorProfile?.instructorCode ??
          null,
        email: session.email,
        fullName: session.fullName,
        phone: session.phone,
        role: session.role,
        avatarUrl: session.avatarUrl,
        mustChangePassword: session.mustChangePassword,
        isActive: true,
        studentProfile: session.studentProfile,
        instructorProfile: session.instructorProfile,
      },
    });
  } catch {
    return NextResponse.json(
      { user: null, error: "Session verification unavailable." },
      { status: 503 }
    );
  }
}
