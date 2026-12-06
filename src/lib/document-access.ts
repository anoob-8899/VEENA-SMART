import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, type SessionPayload } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { assertCanReadDocument } from "@/lib/document-auth";
import { getSignedDocumentUrl } from "@/lib/integrations/cloudinary";

export const DOCUMENT_SAFE_SELECT = {
  id: true,
  ownerId: true,
  uploadedById: true,
  category: true,
  resourceType: true,
  format: true,
  bytes: true,
  originalFilename: true,
  isPrivate: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function handlePrivateDocumentAccess(
  documentId: string,
  session: SessionPayload,
  attachment: boolean
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
  });
  if (!doc) {
    throw new AuthError("Document not found.", 404);
  }

  await assertCanReadDocument(session, doc.ownerId);

  if (!doc.isPrivate) {
    throw new AuthError("Document is not marked as private.", 403);
  }

  const expiresInSeconds = 120;
  const resourceType = doc.resourceType === "raw" ? "raw" : "image";
  const signedUrl = getSignedDocumentUrl({
    publicId: doc.publicId,
    resourceType,
    format: resourceType === "raw" ? "" : doc.format,
    expiresInSeconds,
    attachment,
  });

  await recordAuditLog({
    actorId: session.userId,
    actorRole: session.role,
    action: attachment ? "DOWNLOADED_DOCUMENT" : "VIEWED_DOCUMENT",
    entityType: "Document",
    entityId: doc.id,
    details: {
      ownerId: doc.ownerId,
      category: doc.category,
      attachment,
    },
  });

  return NextResponse.json(
    {
      url: signedUrl,
      expiresInSeconds,
      originalFilename: doc.originalFilename,
      resourceType: doc.resourceType,
      format: doc.format,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
