import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole, toNum } from '@/lib/utils';
import { computeTrueUp } from '@/lib/commission-engine';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE']);
  if (roleError) return roleError;

  const { id } = await params;
  const user = session!.user as any;

  try {
    const deal = await prisma.deal.findUnique({
      where: { id },
      include: {
        commissions: {
          where: { isActive: true },
          include: {
            plan: {
              include: {
                tiers: { orderBy: { minGmPct: 'asc' } },
              },
            },
          },
          take: 1,
        },
      },
    });

    if (!deal) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    if (deal.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: `Deal must be ACTIVE to close out. Current status: ${deal.status}` },
        { status: 422 }
      );
    }

    const body = await req.json();
    const { finalGmPct, closeoutDate, deteriorationAttributedToSales, deteriorationNotes } = body;

    if (finalGmPct === undefined || finalGmPct === null) {
      return NextResponse.json({ error: 'finalGmPct is required' }, { status: 400 });
    }
    if (!closeoutDate) {
      return NextResponse.json({ error: 'closeoutDate is required' }, { status: 400 });
    }

    const finalGm = toNum(finalGmPct);
    const bidGm = toNum(deal.bidGmPct);
    const hasMarginDeteriorated = finalGm < bidGm;

    const activeCalc = deal.commissions[0];
    let trueUpAdjustment = null;

    // If finalGmPct < bidGmPct AND they are in different tiers, create margin true-up
    if (hasMarginDeteriorated && activeCalc) {
      const plan = activeCalc.plan;
      const tiers = plan.tiers;

      // Find tier for bidGmPct
      const bidTier = tiers.find(
        (t) =>
          toNum(t.minGmPct) <= bidGm &&
          (t.maxGmPct == null || toNum(t.maxGmPct) >= bidGm)
      );
      // Find tier for finalGmPct
      const finalTier = tiers.find(
        (t) =>
          toNum(t.minGmPct) <= finalGm &&
          (t.maxGmPct == null || toNum(t.maxGmPct) >= finalGm)
      );

      const differentTiers = bidTier?.id !== finalTier?.id;

      if (differentTiers) {
        const trueUpInput = {
          ncv: toNum(deal.ncv),
          bidGmPct: bidGm,
          finalGmPct: finalGm,
          originalTierRate: bidTier ? toNum(bidTier.rate) : 0,
          finalTierRate: finalTier ? toNum(finalTier.rate) : 0,
          upfrontPct: toNum(plan.upfrontPct),
          postCollPct: toNum(plan.postCollPct),
          originalUpfrontAmount: toNum(activeCalc.upfrontAmount),
          originalPostCollAmount: toNum(activeCalc.postCollAmount),
        };

        const trueUpResult = computeTrueUp(trueUpInput);

        trueUpAdjustment = await prisma.adjustment.create({
          data: {
            dealId: id,
            repId: deal.repId,
            type: 'MARGIN_TRUEUP',
            amount: trueUpResult.trueUpAmount,
            description: `Margin true-up: bid GM ${(bidGm * 100).toFixed(2)}% vs final GM ${(finalGm * 100).toFixed(2)}%`,
            notes: deteriorationNotes,
            status: 'PENDING',
          },
        });
      }
    }

    const updatedDeal = await prisma.deal.update({
      where: { id },
      data: {
        status: 'CLOSED_OUT',
        finalGmPct: finalGm,
        closeoutDate: new Date(closeoutDate),
        hasMarginDeteriorated,
        deteriorationAttributedToSales: deteriorationAttributedToSales ?? false,
        deteriorationNotes,
      },
    });

    await createAuditLog({
      entityType: 'Deal',
      entityId: id,
      action: 'CLOSEOUT',
      userId: user.id,
      after: {
        status: 'CLOSED_OUT',
        finalGmPct: finalGm,
        closeoutDate,
        hasMarginDeteriorated,
        deteriorationAttributedToSales,
        trueUpAdjustmentId: trueUpAdjustment?.id,
        trueUpAmount: trueUpAdjustment?.amount,
      },
    });

    return NextResponse.json({
      deal: updatedDeal,
      trueUpAdjustment,
    });
  } catch (error) {
    console.error(`POST /api/deals/${id}/closeout error:`, error);
    return NextResponse.json({ error: 'Failed to close out deal' }, { status: 500 });
  }
}
