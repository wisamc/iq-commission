import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole } from '@/lib/utils';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE']);
  if (roleError) return roleError;

  const { id } = await params;
  const user = session!.user as any;

  try {
    const adjustment = await prisma.adjustment.findUnique({
      where: { id },
      include: {
        deal: { select: { id: true, title: true } },
        rep: { select: { id: true, name: true, email: true } },
      },
    });

    if (!adjustment) {
      return NextResponse.json({ error: 'Adjustment not found' }, { status: 404 });
    }

    if (adjustment.status !== 'PENDING') {
      return NextResponse.json(
        { error: `Adjustment must be in PENDING status. Current status: ${adjustment.status}` },
        { status: 422 }
      );
    }

    const body = await req.json();
    const { action, reason } = body;

    if (!action || !['approve', 'reject'].includes(action)) {
      return NextResponse.json(
        { error: 'action must be "approve" or "reject"' },
        { status: 400 }
      );
    }

    const newStatus = action === 'approve' ? 'APPROVED' : 'REJECTED';
    const before = { ...adjustment };

    const updated = await prisma.adjustment.update({
      where: { id },
      data: {
        status: newStatus,
        approvedById: user.id,
        approvedAt: new Date(),
        approvalNotes: reason,
      },
      include: {
        deal: { select: { id: true, title: true } },
        rep: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
      },
    });

    await createAuditLog({
      entityType: 'Adjustment',
      entityId: id,
      action: action === 'approve' ? 'APPROVE' : 'REJECT',
      userId: user.id,
      before,
      after: {
        status: newStatus,
        approvedById: user.id,
        reason,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error(`POST /api/adjustments/${id}/approve error:`, error);
    return NextResponse.json({ error: 'Failed to process adjustment approval' }, { status: 500 });
  }
}
