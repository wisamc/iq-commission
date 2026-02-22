import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole, toNum } from '@/lib/utils';
import { computeCommissionForDeal } from '@/lib/commission-engine';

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
      include: { rep: true, account: true },
    });

    if (!deal) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    if (deal.status !== 'PENDING_APPROVAL') {
      return NextResponse.json(
        { error: `Deal must be in PENDING_APPROVAL status to approve. Current status: ${deal.status}` },
        { status: 422 }
      );
    }

    // Find the active commission plan
    // Priority: isDefault=true and effectiveTo is null or in future
    // Fallback: earliest effectiveFrom that covers the deal closeDate
    const now = new Date();
    const dealCloseDate = deal.closeDate || now;

    let plan = await prisma.commissionPlan.findFirst({
      where: {
        isDefault: true,
        effectiveFrom: { lte: dealCloseDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
      },
      include: {
        tiers: { orderBy: { minGmPct: 'asc' } },
        accelerators: { orderBy: { minAttainment: 'asc' } },
        annualBonuses: { orderBy: { minAttainment: 'asc' } },
      },
    });

    if (!plan) {
      // Fallback: find earliest effectiveFrom plan that covers the deal closeDate
      plan = await prisma.commissionPlan.findFirst({
        where: {
          effectiveFrom: { lte: dealCloseDate },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: dealCloseDate } }],
        },
        orderBy: { effectiveFrom: 'asc' },
        include: {
          tiers: { orderBy: { minGmPct: 'asc' } },
          accelerators: { orderBy: { minAttainment: 'asc' } },
          annualBonuses: { orderBy: { minAttainment: 'asc' } },
        },
      });
    }

    if (!plan) {
      return NextResponse.json({ error: 'No active commission plan found' }, { status: 422 });
    }

    // Compute commission snapshot with quarterlyAttainmentPct = 0 initially
    const commissionInput = {
      ncv: toNum(deal.ncv),
      bidGmPct: toNum(deal.bidGmPct),
      contractValue: toNum(deal.contractValue),
      passThrough: toNum(deal.passThrough ?? 0),
      taxes: toNum(deal.taxes ?? 0),
      quarterlyAttainmentPct: 0,
      plan: {
        upfrontPct: toNum(plan.upfrontPct),
        postCollPct: toNum(plan.postCollPct),
        tiers: plan.tiers.map((t) => ({
          minGmPct: toNum(t.minGmPct),
          maxGmPct: t.maxGmPct != null ? toNum(t.maxGmPct) : null,
          rate: toNum(t.rate),
        })),
        accelerators: plan.accelerators.map((a) => ({
          minAttainment: toNum(a.minAttainment),
          maxAttainment: a.maxAttainment != null ? toNum(a.maxAttainment) : null,
          multiplier: toNum(a.multiplier),
        })),
        annualBonuses: plan.annualBonuses.map((b) => ({
          minAttainment: toNum(b.minAttainment),
          maxAttainment: b.maxAttainment != null ? toNum(b.maxAttainment) : null,
          bonusPct: toNum(b.bonusPct),
        })),
      },
    };

    const commissionResult = computeCommissionForDeal(commissionInput);

    // Run all updates in a transaction
    const [updatedDeal, approval, commissionCalc] = await prisma.$transaction(async (tx) => {
      const updatedDeal = await tx.deal.update({
        where: { id },
        data: { status: 'ACTIVE' },
      });

      const approval = await tx.approval.create({
        data: {
          dealId: id,
          approverId: user.id,
          status: 'APPROVED',
          approvedAt: new Date(),
        },
      });

      const commissionCalc = await tx.commissionCalculation.create({
        data: {
          dealId: id,
          planId: plan.id,
          repId: deal.repId,
          ncv: toNum(deal.ncv),
          bidGmPct: toNum(deal.bidGmPct),
          upfrontPct: toNum(plan.upfrontPct),
          postCollPct: toNum(plan.postCollPct),
          tierRate: commissionResult.tierRate,
          upfrontAmount: commissionResult.upfrontAmount,
          postCollAmount: commissionResult.postCollAmount,
          totalCommission: commissionResult.totalCommission,
          quarterlyAttainmentPct: 0,
          acceleratorMultiplier: commissionResult.acceleratorMultiplier ?? 1,
          snapshotData: commissionResult as any,
        },
      });

      return [updatedDeal, approval, commissionCalc];
    });

    await createAuditLog({
      entityType: 'Deal',
      entityId: id,
      action: 'APPROVE',
      userId: user.id,
      after: { status: 'ACTIVE', approvalId: approval.id, commissionCalcId: commissionCalc.id },
    });

    return NextResponse.json({
      deal: updatedDeal,
      approval,
      commissionCalculation: commissionCalc,
    });
  } catch (error) {
    console.error(`POST /api/deals/${id}/approve error:`, error);
    return NextResponse.json({ error: 'Failed to approve deal' }, { status: 500 });
  }
}
