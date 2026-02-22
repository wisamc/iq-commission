import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole, toNum } from '@/lib/utils';
import { computeCancellationClawback } from '@/lib/commission-engine';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE', 'SALES_OPS']);
  if (roleError) return roleError;

  const { id } = await params;
  const user = session!.user as any;

  try {
    const deal = await prisma.deal.findUnique({
      where: { id },
      include: {
        collections: true,
        commissions: {
          where: { isActive: true },
          take: 1,
        },
      },
    });

    if (!deal) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    if (deal.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: `Deal must be ACTIVE to cancel. Current status: ${deal.status}` },
        { status: 422 }
      );
    }

    const body = await req.json();
    const { cancellationDate, reason } = body;

    if (!cancellationDate) {
      return NextResponse.json({ error: 'cancellationDate is required' }, { status: 400 });
    }
    if (!reason) {
      return NextResponse.json({ error: 'reason is required' }, { status: 400 });
    }

    const activeCalc = deal.commissions[0];

    // Find total upfront already paid via PayoutItems (type=UPFRONT) in LOCKED runs
    const upfrontPaidItems = await prisma.payoutItem.findMany({
      where: {
        dealId: id,
        type: 'UPFRONT',
        run: { status: 'LOCKED' },
      },
    });
    const upfrontAlreadyPaid = upfrontPaidItems.reduce((sum, item) => sum + toNum(item.amount), 0);

    // Find post-collection already paid
    const postCollPaidItems = await prisma.payoutItem.findMany({
      where: {
        dealId: id,
        type: 'POST_COLLECTION',
        run: { status: 'LOCKED' },
      },
    });
    const postCollAlreadyPaid = postCollPaidItems.reduce((sum, item) => sum + toNum(item.amount), 0);

    // Compute collection total from collections
    const totalCollected = deal.collections.reduce((sum, c) => sum + toNum(c.amount), 0);
    const ncv = toNum(deal.ncv);

    let clawbackAmount = 0;
    if (activeCalc) {
      const clawbackInput = {
        upfrontAlreadyPaid,
        postCollAlreadyPaid,
        totalCollected,
        ncv,
        upfrontAmount: toNum(activeCalc.upfrontAmount),
        postCollAmount: toNum(activeCalc.postCollAmount),
        cancellationDate: new Date(cancellationDate),
      };
      const clawbackResult = computeCancellationClawback(clawbackInput);
      clawbackAmount = clawbackResult.clawbackAmount;
    }

    const [updatedDeal, adjustment] = await prisma.$transaction(async (tx) => {
      const updatedDeal = await tx.deal.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancellationDate: new Date(cancellationDate),
          cancellationReason: reason,
        },
      });

      let adjustment = null;
      if (Math.abs(clawbackAmount) > 0) {
        adjustment = await tx.adjustment.create({
          data: {
            dealId: id,
            repId: deal.repId,
            type: 'CANCELLATION_CLAWBACK',
            amount: -Math.abs(clawbackAmount), // negative amount for clawback
            description: `Cancellation clawback for deal: ${deal.title}`,
            notes: reason,
            status: 'PENDING',
          },
        });
      }

      return [updatedDeal, adjustment];
    });

    await createAuditLog({
      entityType: 'Deal',
      entityId: id,
      action: 'CANCEL',
      userId: user.id,
      after: {
        status: 'CANCELLED',
        cancellationDate,
        reason,
        clawbackAmount,
        adjustmentId: adjustment?.id,
      },
    });

    return NextResponse.json({
      deal: updatedDeal,
      adjustment,
      clawbackAmount,
    });
  } catch (error) {
    console.error(`POST /api/deals/${id}/cancel error:`, error);
    return NextResponse.json({ error: 'Failed to cancel deal' }, { status: 500 });
  }
}
