import { NextResponse } from "next/server";
import { DocumentCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AuthError, requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { DOCUMENT_SAFE_SELECT } from "@/lib/document-access";
import {
  canInstructorAccessStudentUser,
  INSTRUCTOR_DOCUMENT_CATEGORIES,
  STUDENT_DOCUMENT_CATEGORIES,
} from "@/lib/document-auth";
import {
  CLOUDINARY_FOLDERS,
  deleteFromCloudinary,
  uploadBufferToCloudinary,
  type CloudinaryFolder,
} from "@/lib/integrations/cloudinary";
import {
  assertRequestWithinSizeLimit,
  MAX_DOCUMENT_BYTES,
  validateUploadedFile,
} from "@/lib/upload-validation";

const VALID_CATEGORIES = new Set<string>(Object.values(DocumentCategory));

function parseCategory(raw: FormDataEntryValue | null): DocumentCategory {
  if (typeof raw !== "string" || !VALID_CATEGORIES.has(raw)) {
    throw new AuthError(
      "Invalid document category. Expected LEARNER_LICENCE, DRIVING_LICENCE, INSTRUCTOR_LICENCE, or OTHER.",
      400
    );
  }
  return raw as DocumentCategory;
}

async function resolveUploadOwnerAndFolder(
  sessionUserId: string,
  sessionRole: "STUDENT" | "INSTRUCTOR" | "ADMIN",
  category: DocumentCategory,
  formData: FormData
): Promise<{ ownerId: string; folder: CloudinaryFolder }> {
  if (sessionRole === "STUDENT") {
    if (!STUDENT_DOCUMENT_CATEGORIES.has(category)) {
      throw new AuthError("Students cannot upload instructor licence documents.", 403);
    }
    const profile = await prisma.studentProfile.findUnique({
      where: { userId: sessionUserId },
      select: { id: true },
    });
    if (!profile) {
      throw new AuthError("Student profile not found.", 404);
    }
    return {
      ownerId: sessionUserId,
      folder: CLOUDINARY_FOLDERS.STUDENT_DOCUMENTS,
    };
  }

  if (sessionRole === "INSTRUCTOR") {
    if (!INSTRUCTOR_DOCUMENT_CATEGORIES.has(category)) {
      throw new AuthError("Instructors can only upload instructor licence or supporting documents.", 403);
    }
    const profile = await prisma.instructorProfile.findUnique({
      where: { userId: sessionUserId },
      select: { id: true, canEditProfile: true },
    });
    if (!profile) {
      throw new AuthError("Instructor profile not found.", 404);
    }
    if (!profile.canEditProfile) {
      throw new AuthError("Profile editing is disabled by Admin.", 403);
    }
    return {
      ownerId: sessionUserId,
      folder: CLOUDINARY_FOLDERS.INSTRUCTOR_DOCUMENTS,
    };
  }

  // ADMIN: must specify target studentId, instructorId, or ownerId
  const studentId = formData.get("studentId");
  const instructorId = formData.get("instructorId");
  const ownerIdParam = formData.get("ownerId");

  let targetUser: { id: string; role: string } | null = null;
  if (typeof studentId === "string" && studentId.trim()) {
    const stu = await prisma.studentProfile.findUnique({
      where: { id: studentId.trim() },
      include: { user: { select: { id: true, role: true } } },
    });
    targetUser = stu?.user ?? null;
  } else if (typeof instructorId === "string" && instructorId.trim()) {
    const inst = await prisma.instructorProfile.findUnique({
      where: { id: instructorId.trim() },
      include: { user: { select: { id: true, role: true } } },
    });
    targetUser = inst?.user ?? null;
  } else if (typeof ownerIdParam === "string" && ownerIdParam.trim()) {
    targetUser = await prisma.user.findUnique({
      where: { id: ownerIdParam.trim() },
      select: { id: true, role: true },
    });
  } else {
    throw new AuthError("Admin must specify studentId, instructorId, or ownerId.", 400);
  }

  if (!targetUser) {
    throw new AuthError("Target user not found.", 404);
  }

  if (targetUser.role === "STUDENT") {
    if (!STUDENT_DOCUMENT_CATEGORIES.has(category)) {
      throw new AuthError("Invalid document category for a student.", 400);
    }
    return {
      ownerId: targetUser.id,
      folder: CLOUDINARY_FOLDERS.STUDENT_DOCUMENTS,
    };
  }

  if (targetUser.role === "INSTRUCTOR") {
    if (!INSTRUCTOR_DOCUMENT_CATEGORIES.has(category)) {
      throw new AuthError("Invalid document category for an instructor.", 400);
    }
    return {
      ownerId: targetUser.id,
      folder: CLOUDINARY_FOLDERS.INSTRUCTOR_DOCUMENTS,
    };
  }

  throw new AuthError("Documents can only be attached to student or instructor accounts.", 400);
}

export async function GET(req: Request) {
  try {
    const session = await requireRole(["STUDENT", "INSTRUCTOR", "ADMIN"]);
    const url = new URL(req.url);
    const categoryParam = url.searchParams.get("category");
    const studentIdParam = url.searchParams.get("studentId");
    const instructorIdParam = url.searchParams.get("instructorId");
    const ownerIdParam = url.searchParams.get("ownerId");

    let categoryFilter: DocumentCategory | undefined;
    if (categoryParam) {
      if (!VALID_CATEGORIES.has(categoryParam)) {
        return NextResponse.json({ error: "Invalid category filter." }, { status: 400 });
      }
      categoryFilter = categoryParam as DocumentCategory;
    }

    let ownerIdFilter: string | undefined;

    if (session.role === "STUDENT") {
      if (ownerIdParam && ownerIdParam !== session.userId) {
        return NextResponse.json(
          { error: "You do not have permission to view another user's documents." },
          { status: 403 }
        );
      }
      if (studentIdParam || instructorIdParam) {
        const ownStudent = await prisma.studentProfile.findUnique({
          where: { userId: session.userId },
          select: { id: true },
        });
        if (instructorIdParam || (studentIdParam && studentIdParam !== ownStudent?.id)) {
          return NextResponse.json(
            { error: "You do not have permission to view another user's documents." },
            { status: 403 }
          );
        }
      }
      ownerIdFilter = session.userId;
    } else if (session.role === "INSTRUCTOR") {
      if (studentIdParam) {
        const student = await prisma.studentProfile.findUnique({
          where: { id: studentIdParam },
          select: { userId: true },
        });
        if (!student) {
          return NextResponse.json({ error: "Student not found." }, { status: 404 });
        }
        const allowed = await canInstructorAccessStudentUser(session.userId, student.userId);
        if (!allowed) {
          return NextResponse.json(
            { error: "You can only view documents for students assigned to you." },
            { status: 403 }
          );
        }
        ownerIdFilter = student.userId;
      } else if (ownerIdParam && ownerIdParam !== session.userId) {
        const allowed = await canInstructorAccessStudentUser(session.userId, ownerIdParam);
        if (!allowed) {
          return NextResponse.json(
            { error: "You can only view documents for students assigned to you." },
            { status: 403 }
          );
        }
        ownerIdFilter = ownerIdParam;
      } else {
        ownerIdFilter = session.userId;
      }
    } else {
      // ADMIN
      if (studentIdParam) {
        const stu = await prisma.studentProfile.findUnique({
          where: { id: studentIdParam },
          select: { userId: true },
        });
        if (!stu) return NextResponse.json({ error: "Student not found." }, { status: 404 });
        ownerIdFilter = stu.userId;
      } else if (instructorIdParam) {
        const inst = await prisma.instructorProfile.findUnique({
          where: { id: instructorIdParam },
          select: { userId: true },
        });
        if (!inst) return NextResponse.json({ error: "Instructor not found." }, { status: 404 });
        ownerIdFilter = inst.userId;
      } else if (ownerIdParam) {
        ownerIdFilter = ownerIdParam;
      }
    }

    const documents = await prisma.document.findMany({
      where: {
        ...(ownerIdFilter ? { ownerId: ownerIdFilter } : {}),
        ...(categoryFilter ? { category: categoryFilter } : {}),
      },
      select: DOCUMENT_SAFE_SELECT,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ documents });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["STUDENT", "INSTRUCTOR", "ADMIN"]);
    assertRequestWithinSizeLimit(req, MAX_DOCUMENT_BYTES);

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: "Invalid multipart/form-data payload." }, { status: 400 });
    }

    const category = parseCategory(formData.get("category"));
    const file = await validateUploadedFile(formData.get("file"), "LICENCE_DOCUMENT");
    const { ownerId, folder } = await resolveUploadOwnerAndFolder(
      session.userId,
      session.role,
      category,
      formData
    );

    const uploaded = await uploadBufferToCloudinary({
      buffer: file.buffer,
      folder,
      resourceType: file.resourceType,
      deliveryType: "authenticated",
      publicId: file.serverPublicId,
      allowedFormats: file.resourceType === "image" ? ["jpg", "jpeg", "png", "webp"] : ["pdf"],
    });

    let created;
    try {
      created = await prisma.document.create({
        data: {
          ownerId,
          uploadedById: session.userId,
          category,
          publicId: uploaded.publicId,
          resourceType: uploaded.resourceType,
          format: uploaded.format || file.extension,
          bytes: uploaded.bytes,
          originalFilename: file.originalFilename,
          isPrivate: true,
        },
        select: DOCUMENT_SAFE_SELECT,
      });
    } catch (dbErr) {
      // Compensate: clean up the newly uploaded Cloudinary asset if DB insert fails
      try {
        await deleteFromCloudinary({
          publicId: uploaded.publicId,
          resourceType: uploaded.resourceType,
          deliveryType: "authenticated",
        });
      } catch (cleanupErr) {
        console.error(
          "[DocumentUpload] Failed to clean up orphaned Cloudinary asset after DB error:",
          uploaded.publicId,
          cleanupErr
        );
      }
      throw dbErr;
    }

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "UPLOADED_DOCUMENT",
      entityType: "Document",
      entityId: created.id,
      details: {
        ownerId,
        category,
        resourceType: created.resourceType,
        format: created.format,
        bytes: created.bytes,
      },
    });

    return NextResponse.json({ document: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
