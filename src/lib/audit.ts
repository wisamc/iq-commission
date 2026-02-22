import prisma from './prisma';
import { AuditAction } from '@prisma/client';

interface CreateAuditLogParams {
  userId: string;
  entityType: string;
  entityId: string;
  action: AuditAction | string;
  before?: object | null;
  after?: object | null;
  dealId?: string;
  metadata?: object;
}

/**
 * Write an audit log entry. Failures are silently caught so they
 * never break the main request flow.
 */
export async function createAuditLog(params: CreateAuditLogParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId,
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action as AuditAction,
        before: params.before ?? undefined,
        after: params.after ?? undefined,
        dealId: params.dealId,
        metadata: params.metadata ?? undefined,
      },
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit entry:', err);
  }
}

// Backwards-compatible alias
export { createAuditLog as auditLog };
