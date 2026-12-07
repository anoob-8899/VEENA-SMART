import type { Role } from "@prisma/client";
import { prisma } from "./prisma";
import { invalidateAdminOverviewCache } from "./server-cache";

interface AuditInput {
  actorId: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown> | string | null;
  ipAddress?: string | null;
}

export async function recordAuditLog(input: AuditInput): Promise<void> {
  invalidateAdminOverviewCache();
  try {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        details:
          typeof input.details === "string"
            ? input.details
            : input.details
              ? JSON.stringify(input.details)
              : null,
        ipAddress: input.ipAddress ?? null,
      },
    });
  } catch (err) {
    console.error("[AuditLog] Failed to persist audit entry:", err);
  }
}
