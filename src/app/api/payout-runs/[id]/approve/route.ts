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
    const run = await prisma.payoutRun.findUnique({
      where: { id },
      include: { _count: { select: { items: true } } },
    });

    if (!run) {
      return NextResponse.json({ error: 'Payout run not found' }, { status: 404 });
    }

    if (run.status !== 'PENDING_APPROVAL') {
      return NextResponse.json(
        { error: `Payout run must be in PENDING_APPROVAL status to approve. Current status: ${run.status}` },
        { status: 422 }
      );
    }

    const approvedAt = new Date();

    const updatedRun = await prisma.payoutRun.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvedAt,
        approvedById: user.id,
      },
      include: {
        approvedBy: { select: { id: true, name: true, email: true } },
        _count: { select: { items: true } },
      },
    });

    await createAuditLog({
      entityType: 'PayoutRun',
      entityId: id,
      action: 'APPROVE',
      userId: user.id,
      after: {
        status: 'APPROVED',
        approvedAt,
        approvedById: user.id,
      },
    });

    return NextResponse.json(updatedRun);
  } catch (error) {
    console.error(`POST /api/payout-runs/${id}/approve error:`, error);
    return NextResponse.json({ error: 'Failed to approve payout run' }, { status: 500 });
  }
}
