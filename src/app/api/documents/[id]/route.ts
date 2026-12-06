import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { DOCUMENT_SAFE_SELECT } from "@/lib/document-access";
import { assertCanDeleteDocument, assertCanReadDocument } from "@/lib/document-auth";
import { deleteFromCloudinary } from "@/lib/integrations/cloudinary";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["STUDENT", "INSTRUCTOR", "ADMIN"]);
    const { id } = await context.params;

    const doc = await prisma.document.findUnique({
      where: { id },
      select: DOCUMENT_SAFE_SELECT,
    });
    if (!doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    await assertCanReadDocument(session, doc.ownerId);

    return NextResponse.json({ document: doc });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["STUDENT", "INSTRUCTOR", "ADMIN"]);
    const { id } = await context.params;

    const doc = await prisma.document.findUnique({
      where: { id },
    });
    if (!doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    await assertCanDeleteDocument(session, doc.ownerId);

    const resourceType = doc.resourceType === "raw" ? "raw" : "image";
    const deliveryType = doc.isPrivate ? "authenticated" : "upload";

    let deletion: { result: string };
    try {
      deletion = await deleteFromCloudinary({
        publicId: doc.publicId,
        resourceType,
        deliveryType,
      });
    } catch (cloudErr) {
      console.error(
        "[DocumentDelete] Cloudinary deletion threw an error for document:",
        doc.id,
        cloudErr
      );
      return NextResponse.json(
        { error: "Failed to delete document from storage. Metadata preserved." },
        { status: 502 }
      );
    }

    if (deletion.result !== "ok") {
      console.error(
        "[DocumentDelete] Cloudinary did not confirm deletion for document:",
        doc.id,
        "result:",
        deletion.result
      );
      return NextResponse.json(
        { error: "Storage did not confirm document deletion. Metadata preserved." },
        { status: 502 }
      );
    }

    await prisma.document.delete({
      where: { id: doc.id },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "DELETED_DOCUMENT",
      entityType: "Document",
      entityId: doc.id,
      details: {
        ownerId: doc.ownerId,
        category: doc.category,
        originalFilename: doc.originalFilename,
      },
    });

    return NextResponse.json({ deleted: true, id: doc.id });
  } catch (err) {
    return handleApiError(err);
  }
}
