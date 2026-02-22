import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole, toNum } from '@/lib/utils';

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
      include: { items: true },
    });

    if (!run) {
      return NextResponse.json({ error: 'Payout run not found' }, { status: 404 });
    }

    if (run.status !== 'DRAFT') {
      return NextResponse.json(
        { error: `Payout run must be in DRAFT status to generate items. Current status: ${run.status}` },
        { status: 422 }
      );
    }

    // Step 1: Find all ACTIVE/CLOSED_OUT deals with active CommissionCalculations
    const activeCalcs = await prisma.commissionCalculation.findMany({
      where: {
        isActive: true,
        deal: { status: { in: ['ACTIVE', 'CLOSED_OUT'] } },
      },
      include: {
        deal: {
          include: {
            collections: true,
          },
        },
        rep: { select: { id: true, name: true, email: true } },
      },
    });

    // Step 2: For each deal/rep, compute what's owed
    const payoutItemsData: Array<{
      runId: string;
      dealId: string;
      repId: string;
      type: string;
      amount: number;
      description: string;
      adjustmentId?: string;
    }> = [];

    for (const calc of activeCalcs) {
      const dealId = calc.dealId;
      const repId = calc.repId;

      // --- Upfront commission ---
      // Find total upfront paid in LOCKED runs
      const upfrontPaidInLockedRuns = await prisma.payoutItem.aggregate({
        where: {
          dealId,
          repId,
          type: 'UPFRONT',
          run: { status: 'LOCKED' },
        },
        _sum: { amount: true },
      });
      const upfrontAlreadyPaid = toNum(upfrontPaidInLockedRuns._sum.amount ?? 0);
      const upfrontOwed = toNum(calc.upfrontAmount);
      const upfrontNet = upfrontOwed - upfrontAlreadyPaid;

      if (upfrontNet > 0.01) {
        payoutItemsData.push({
          runId: id,
          dealId,
          repId,
          type: 'UPFRONT',
          amount: Math.round(upfrontNet * 100) / 100,
          description: `Upfront commission for deal: ${calc.deal.title}`,
        });
      }

      // --- Post-collection commission ---
      // Compute current collection percentage
      const totalCollected = calc.deal.collections.reduce((sum, c) => sum + toNum(c.amount), 0);
      const ncv = toNum(calc.deal.ncv);
      const collectionPct = ncv > 0 ? Math.min(totalCollected / ncv, 1) : 0;
      const postCollPayable = toNum(calc.postCollAmount) * collectionPct;

      // Find total post-collection paid in LOCKED runs
      const postCollPaidInLockedRuns = await prisma.payoutItem.aggregate({
        where: {
          dealId,
          repId,
          type: 'POST_COLLECTION',
          run: { status: 'LOCKED' },
        },
        _sum: { amount: true },
      });
      const postCollAlreadyPaid = toNum(postCollPaidInLockedRuns._sum.amount ?? 0);
      const postCollNet = postCollPayable - postCollAlreadyPaid;

      if (postCollNet > 0.01) {
        payoutItemsData.push({
          runId: id,
          dealId,
          repId,
          type: 'POST_COLLECTION',
          amount: Math.round(postCollNet * 100) / 100,
          description: `Post-collection commission for deal: ${calc.deal.title} (${(collectionPct * 100).toFixed(1)}% collected)`,
        });
      }
    }

    // Step 3: Include APPROVED Adjustments not yet applied in a LOCKED run
    const pendingAdjustments = await prisma.adjustment.findMany({
      where: {
        status: 'APPROVED',
        payoutItems: {
          none: {
            run: { status: 'LOCKED' },
          },
        },
      },
      include: {
        deal: { select: { id: true, title: true } },
      },
    });

    for (const adj of pendingAdjustments) {
      payoutItemsData.push({
        runId: id,
        dealId: adj.dealId,
        repId: adj.repId,
        type: 'ADJUSTMENT',
        amount: Math.round(toNum(adj.amount) * 100) / 100,
        description: adj.description || `Adjustment: ${adj.type}`,
        adjustmentId: adj.id,
      });
    }

    // Step 4: Replace existing DRAFT items with newly computed items
    await prisma.$transaction(async (tx) => {
      // Delete existing draft items for this run
      await tx.payoutItem.deleteMany({ where: { runId: id } });

      // Create new items
      if (payoutItemsData.length > 0) {
        await tx.payoutItem.createMany({
          data: payoutItemsData.map((item) => ({
            runId: item.runId,
            dealId: item.dealId,
            repId: item.repId,
            type: item.type,
            amount: item.amount,
            description: item.description,
            adjustmentId: item.adjustmentId ?? null,
          })),
        });
      }

      // Step 5: Update run.totalAmount
      const totalAmount = payoutItemsData.reduce((sum, item) => sum + item.amount, 0);
      await tx.payoutRun.update({
        where: { id },
        data: {
          totalAmount: Math.round(totalAmount * 100) / 100,
          generatedAt: new Date(),
        },
      });
    });

    const updatedRun = await prisma.payoutRun.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            deal: { select: { id: true, title: true } },
            rep: { select: { id: true, name: true, email: true } },
          },
        },
        _count: { select: { items: true } },
      },
    });

    await createAuditLog({
      entityType: 'PayoutRun',
      entityId: id,
      action: 'GENERATE',
      userId: user.id,
      after: {
        totalAmount: updatedRun?.totalAmount,
        itemCount: updatedRun?.items.length,
      },
    });

    return NextResponse.json({
      run: updatedRun,
      summary: {
        totalItems: payoutItemsData.length,
        totalAmount: Math.round(payoutItemsData.reduce((s, i) => s + i.amount, 0) * 100) / 100,
        upfrontItems: payoutItemsData.filter((i) => i.type === 'UPFRONT').length,
        postCollItems: payoutItemsData.filter((i) => i.type === 'POST_COLLECTION').length,
        adjustmentItems: payoutItemsData.filter((i) => i.type === 'ADJUSTMENT').length,
      },
    });
  } catch (error) {
    console.error(`POST /api/payout-runs/${id}/generate error:`, error);
    return NextResponse.json({ error: 'Failed to generate payout items' }, { status: 500 });
  }
}
