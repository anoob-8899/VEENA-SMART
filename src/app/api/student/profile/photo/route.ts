import { prisma } from "@/lib/prisma";
import { AuthError, requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { CLOUDINARY_FOLDERS } from "@/lib/integrations/cloudinary";
import {
  handleProfilePhotoDelete,
  handleProfilePhotoUpload,
  type ProfilePhotoTarget,
} from "@/lib/profile-photo";

async function resolveStudentTarget(
  sessionUserId: string,
  sessionRole: "STUDENT" | "ADMIN",
  studentIdParam: string | null,
  userIdParam: string | null
): Promise<ProfilePhotoTarget> {
  if (sessionRole === "STUDENT") {
    const profile = await prisma.studentProfile.findUnique({
      where: { userId: sessionUserId },
      include: { user: { select: { id: true, avatarPublicId: true } } },
    });
    if (!profile) {
      throw new AuthError("Student profile not found.", 404);
    }
    if (
      (studentIdParam && studentIdParam !== profile.id) ||
      (userIdParam && userIdParam !== profile.user.id)
    ) {
      throw new AuthError("Cannot modify another student's profile photo.", 403);
    }
    return {
      userId: profile.user.id,
      previousAvatarPublicId: profile.user.avatarPublicId,
      folder: CLOUDINARY_FOLDERS.STUDENT_PROFILES,
      entityType: "StudentProfile",
      entityId: profile.id,
    };
  }

  if (!studentIdParam && !userIdParam) {
    throw new AuthError("Admin must specify studentId or userId.", 400);
  }

  const profile = await prisma.studentProfile.findFirst({
    where: studentIdParam ? { id: studentIdParam } : { userId: userIdParam! },
    include: { user: { select: { id: true, role: true, avatarPublicId: true } } },
  });
  if (!profile || profile.user.role !== "STUDENT") {
    throw new AuthError("Student profile not found.", 404);
  }

  return {
    userId: profile.user.id,
    previousAvatarPublicId: profile.user.avatarPublicId,
    folder: CLOUDINARY_FOLDERS.STUDENT_PROFILES,
    entityType: "StudentProfile",
    entityId: profile.id,
  };
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["STUDENT", "ADMIN"]);
    const role = session.role as "STUDENT" | "ADMIN";
    return await handleProfilePhotoUpload(req, session, (formData) => {
      const studentId = formData.get("studentId");
      const userId = formData.get("userId");
      return resolveStudentTarget(
        session.userId,
        role,
        typeof studentId === "string" && studentId.trim() ? studentId.trim() : null,
        typeof userId === "string" && userId.trim() ? userId.trim() : null
      );
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await requireRole(["STUDENT", "ADMIN"]);
    const role = session.role as "STUDENT" | "ADMIN";
    const url = new URL(req.url);
    const target = await resolveStudentTarget(
      session.userId,
      role,
      url.searchParams.get("studentId"),
      url.searchParams.get("userId")
    );
    return await handleProfilePhotoDelete(session, target);
  } catch (err) {
    return handleApiError(err);
  }
}
