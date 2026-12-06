import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { handlePrivateDocumentAccess } from "@/lib/document-access";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["STUDENT", "INSTRUCTOR", "ADMIN"]);
    const { id } = await context.params;
    return await handlePrivateDocumentAccess(id, session, false);
  } catch (err) {
    return handleApiError(err);
  }
}
