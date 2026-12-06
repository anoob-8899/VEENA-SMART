import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { type SessionPayload } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import {
  deleteFromCloudinary,
  uploadBufferToCloudinary,
  type CloudinaryFolder,
} from "@/lib/integrations/cloudinary";
import {
  assertRequestWithinSizeLimit,
  MAX_PROFILE_PHOTO_BYTES,
  validateUploadedFile,
} from "@/lib/upload-validation";

export interface ProfilePhotoTarget {
  userId: string;
  previousAvatarPublicId: string | null;
  folder: CloudinaryFolder;
  entityType: "StudentProfile" | "InstructorProfile";
  entityId: string;
}

export async function handleProfilePhotoUpload(
  req: Request,
  session: SessionPayload,
  resolveTarget: (formData: FormData) => Promise<ProfilePhotoTarget>
) {
  assertRequestWithinSizeLimit(req, MAX_PROFILE_PHOTO_BYTES);

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart/form-data payload." }, { status: 400 });
  }

  const target = await resolveTarget(formData);
  const file = await validateUploadedFile(formData.get("file"), "PROFILE_PHOTO");

  const uploaded = await uploadBufferToCloudinary({
    buffer: file.buffer,
    folder: target.folder,
    resourceType: "image",
    deliveryType: "upload",
    publicId: file.serverPublicId,
    allowedFormats: ["jpg", "jpeg", "png", "webp"],
  });

  try {
    await prisma.user.update({
      where: { id: target.userId },
      data: {
        avatarUrl: uploaded.secureUrl,
        avatarPublicId: uploaded.publicId,
      },
    });
  } catch (dbErr) {
    // Compensate: remove the newly uploaded Cloudinary asset if DB update fails
    try {
      await deleteFromCloudinary({
        publicId: uploaded.publicId,
        resourceType: "image",
        deliveryType: "upload",
      });
    } catch (cleanupErr) {
      console.error(
        "[ProfilePhoto] Failed to clean up orphaned Cloudinary upload after DB error:",
        uploaded.publicId,
        cleanupErr
      );
    }
    throw dbErr;
  }

  // Only after DB update succeeds, delete the previous asset if one existed
  if (target.previousAvatarPublicId && target.previousAvatarPublicId !== uploaded.publicId) {
    try {
      await deleteFromCloudinary({
        publicId: target.previousAvatarPublicId,
        resourceType: "image",
        deliveryType: "upload",
      });
    } catch (cleanupErr) {
      console.warn(
        "[ProfilePhoto] Replacement succeeded, but failed to delete previous Cloudinary asset:",
        target.previousAvatarPublicId,
        cleanupErr
      );
    }
  }

  await recordAuditLog({
    actorId: session.userId,
    actorRole: session.role,
    action: "UPDATED_PROFILE_PHOTO",
    entityType: target.entityType,
    entityId: target.entityId,
    details: {
      targetUserId: target.userId,
      bytes: uploaded.bytes,
      format: uploaded.format,
    },
  });

  return NextResponse.json({
    avatarUrl: uploaded.secureUrl,
  });
}

export async function handleProfilePhotoDelete(
  session: SessionPayload,
  target: ProfilePhotoTarget
) {
  if (target.previousAvatarPublicId) {
    const deletion = await deleteFromCloudinary({
      publicId: target.previousAvatarPublicId,
      resourceType: "image",
      deliveryType: "upload",
    });

    if (deletion.result !== "ok" && deletion.result !== "not found") {
      console.error(
        "[ProfilePhoto] Cloudinary refused deletion for asset:",
        target.previousAvatarPublicId,
        "result:",
        deletion.result
      );
      return NextResponse.json(
        { error: "Unable to delete profile photo from storage." },
        { status: 502 }
      );
    }
  }

  await prisma.user.update({
    where: { id: target.userId },
    data: {
      avatarUrl: null,
      avatarPublicId: null,
    },
  });

  await recordAuditLog({
    actorId: session.userId,
    actorRole: session.role,
    action: "DELETED_PROFILE_PHOTO",
    entityType: target.entityType,
    entityId: target.entityId,
    details: { targetUserId: target.userId },
  });

  return NextResponse.json({ deleted: true });
}
