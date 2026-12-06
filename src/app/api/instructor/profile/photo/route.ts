import { prisma } from "@/lib/prisma";
import { AuthError, requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { CLOUDINARY_FOLDERS } from "@/lib/integrations/cloudinary";
import {
  handleProfilePhotoDelete,
  handleProfilePhotoUpload,
  type ProfilePhotoTarget,
} from "@/lib/profile-photo";

async function resolveInstructorTarget(
  sessionUserId: string,
  sessionRole: "INSTRUCTOR" | "ADMIN",
  instructorIdParam: string | null,
  userIdParam: string | null
): Promise<ProfilePhotoTarget> {
  if (sessionRole === "INSTRUCTOR") {
    const profile = await prisma.instructorProfile.findUnique({
      where: { userId: sessionUserId },
      include: { user: { select: { id: true, avatarPublicId: true } } },
    });
    if (!profile) {
      throw new AuthError("Instructor profile not found.", 404);
    }
    if (
      (instructorIdParam && instructorIdParam !== profile.id) ||
      (userIdParam && userIdParam !== profile.user.id)
    ) {
      throw new AuthError("Cannot modify another instructor's profile photo.", 403);
    }
    if (!profile.canEditProfile) {
      throw new AuthError("Profile editing is disabled by Admin.", 403);
    }
    return {
      userId: profile.user.id,
      previousAvatarPublicId: profile.user.avatarPublicId,
      folder: CLOUDINARY_FOLDERS.INSTRUCTOR_PROFILES,
      entityType: "InstructorProfile",
      entityId: profile.id,
    };
  }

  if (!instructorIdParam && !userIdParam) {
    throw new AuthError("Admin must specify instructorId or userId.", 400);
  }

  const profile = await prisma.instructorProfile.findFirst({
    where: instructorIdParam ? { id: instructorIdParam } : { userId: userIdParam! },
    include: { user: { select: { id: true, role: true, avatarPublicId: true } } },
  });
  if (!profile || profile.user.role !== "INSTRUCTOR") {
    throw new AuthError("Instructor profile not found.", 404);
  }

  return {
    userId: profile.user.id,
    previousAvatarPublicId: profile.user.avatarPublicId,
    folder: CLOUDINARY_FOLDERS.INSTRUCTOR_PROFILES,
    entityType: "InstructorProfile",
    entityId: profile.id,
  };
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["INSTRUCTOR", "ADMIN"]);
    const role = session.role as "INSTRUCTOR" | "ADMIN";
    return await handleProfilePhotoUpload(req, session, (formData) => {
      const instructorId = formData.get("instructorId");
      const userId = formData.get("userId");
      return resolveInstructorTarget(
        session.userId,
        role,
        typeof instructorId === "string" && instructorId.trim() ? instructorId.trim() : null,
        typeof userId === "string" && userId.trim() ? userId.trim() : null
      );
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await requireRole(["INSTRUCTOR", "ADMIN"]);
    const role = session.role as "INSTRUCTOR" | "ADMIN";
    const url = new URL(req.url);
    const target = await resolveInstructorTarget(
      session.userId,
      role,
      url.searchParams.get("instructorId"),
      url.searchParams.get("userId")
    );
    return await handleProfilePhotoDelete(session, target);
  } catch (err) {
    return handleApiError(err);
  }
}
