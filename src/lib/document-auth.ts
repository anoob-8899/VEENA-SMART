import { prisma } from "@/lib/prisma";
import { AuthError, type SessionPayload } from "@/lib/auth";
import type { DocumentCategory } from "@prisma/client";

export const STUDENT_DOCUMENT_CATEGORIES: ReadonlySet<DocumentCategory> = new Set([
  "LEARNER_LICENCE",
  "DRIVING_LICENCE",
  "OTHER",
]);

export const INSTRUCTOR_DOCUMENT_CATEGORIES: ReadonlySet<DocumentCategory> = new Set([
  "INSTRUCTOR_LICENCE",
  "OTHER",
]);

export async function canInstructorAccessStudentUser(
  instructorUserId: string,
  studentUserId: string
): Promise<boolean> {
  const instructor = await prisma.instructorProfile.findUnique({
    where: { userId: instructorUserId },
    select: { id: true, isActive: true },
  });
  if (!instructor || !instructor.isActive) return false;

  const student = await prisma.studentProfile.findUnique({
    where: { userId: studentUserId },
    select: { assignedInstructorId: true },
  });
  if (!student) return false;

  return student.assignedInstructorId === instructor.id;
}

export async function assertCanReadDocument(
  session: SessionPayload,
  ownerId: string
): Promise<void> {
  if (session.role === "ADMIN") return;
  if (session.role === "STUDENT") {
    if (ownerId !== session.userId) {
      throw new AuthError("You do not have permission to access this document.", 403);
    }
    return;
  }
  if (session.role === "INSTRUCTOR") {
    if (ownerId === session.userId) return;
    const isAssigned = await canInstructorAccessStudentUser(session.userId, ownerId);
    if (!isAssigned) {
      throw new AuthError("You can only view documents for students assigned to you.", 403);
    }
    return;
  }
  throw new AuthError("Insufficient permissions for this resource", 403);
}

export async function assertCanDeleteDocument(
  session: SessionPayload,
  ownerId: string
): Promise<void> {
  if (session.role === "ADMIN") return;
  if (ownerId === session.userId) {
    if (session.role === "INSTRUCTOR") {
      const profile = await prisma.instructorProfile.findUnique({
        where: { userId: session.userId },
        select: { canEditProfile: true },
      });
      if (!profile || !profile.canEditProfile) {
        throw new AuthError("Profile editing is disabled by Admin.", 403);
      }
    }
    return;
  }
  throw new AuthError("You do not have permission to delete this document.", 403);
}
