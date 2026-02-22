import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole, toNum } from '@/lib/utils';

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  try {
    const plans = await prisma.commissionPlan.findMany({
      orderBy: { effectiveFrom: 'desc' },
      include: {
        tiers: { orderBy: { minGmPct: 'asc' } },
        accelerators: { orderBy: { minAttainment: 'asc' } },
        annualBonuses: { orderBy: { minAttainment: 'asc' } },
        _count: { select: { calculations: true } },
      },
    });

    return NextResponse.json({ data: plans });
  } catch (error) {
    console.error('GET /api/commission-plans error:', error);
    return NextResponse.json({ error: 'Failed to fetch commission plans' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE']);
  if (roleError) return roleError;

  const user = session!.user as any;

  try {
    const body = await req.json();
    const {
      name,
      description,
      effectiveFrom,
      effectiveTo,
      upfrontPct,
      postCollPct,
      isDefault,
      marginTiers = [],
      quarterlyAccelerators = [],
      annualBonuses = [],
    } = body;

    if (!name) return NextResponse.json({ error: 'name is required' }, { status: 400 });
    if (!effectiveFrom) return NextResponse.json({ error: 'effectiveFrom is required' }, { status: 400 });
    if (upfrontPct === undefined || upfrontPct === null) {
      return NextResponse.json({ error: 'upfrontPct is required' }, { status: 400 });
    }
    if (postCollPct === undefined || postCollPct === null) {
      return NextResponse.json({ error: 'postCollPct is required' }, { status: 400 });
    }

    // Validate tiers
    for (const tier of marginTiers) {
      if (tier.minGmPct === undefined || tier.rate === undefined) {
        return NextResponse.json(
          { error: 'Each margin tier must have minGmPct and rate' },
          { status: 400 }
        );
      }
    }

    const plan = await prisma.commissionPlan.create({
      data: {
        name,
        description,
        effectiveFrom: new Date(effectiveFrom),
        effectiveTo: effectiveTo ? new Date(effectiveTo) : null,
        upfrontPct: toNum(upfrontPct),
        postCollPct: toNum(postCollPct),
        isDefault: isDefault ?? false,
        tiers: {
          create: marginTiers.map((tier: any) => ({
            minGmPct: toNum(tier.minGmPct),
            maxGmPct: tier.maxGmPct != null ? toNum(tier.maxGmPct) : null,
            rate: toNum(tier.rate),
          })),
        },
        accelerators: {
          create: quarterlyAccelerators.map((acc: any) => ({
            minAttainment: toNum(acc.minAttainment),
            maxAttainment: acc.maxAttainment != null ? toNum(acc.maxAttainment) : null,
            multiplier: toNum(acc.multiplier),
          })),
        },
        annualBonuses: {
          create: annualBonuses.map((bonus: any) => ({
            minAttainment: toNum(bonus.minAttainment),
            maxAttainment: bonus.maxAttainment != null ? toNum(bonus.maxAttainment) : null,
            bonusPct: toNum(bonus.bonusPct),
          })),
        },
      },
      include: {
        tiers: { orderBy: { minGmPct: 'asc' } },
        accelerators: { orderBy: { minAttainment: 'asc' } },
        annualBonuses: { orderBy: { minAttainment: 'asc' } },
      },
    });

    await createAuditLog({
      entityType: 'CommissionPlan',
      entityId: plan.id,
      action: 'CREATE',
      userId: user.id,
      after: plan,
    });

    return NextResponse.json(plan, { status: 201 });
  } catch (error) {
    console.error('POST /api/commission-plans error:', error);
    return NextResponse.json({ error: 'Failed to create commission plan' }, { status: 500 });
  }
}
