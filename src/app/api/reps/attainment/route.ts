import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { requireAuth, toNum } from '@/lib/utils';

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const user = session!.user as any;
  const { searchParams } = new URL(req.url);

  let repId = searchParams.get('repId');
  const year = searchParams.get('year');
  const quarter = searchParams.get('quarter');

  // REPs can only see their own attainment
  if (user.role === 'REP') {
    repId = user.id;
  }

  if (!year) {
    return NextResponse.json({ error: 'year is required' }, { status: 400 });
  }

  const yearNum = parseInt(year, 10);
  const quarterNum = quarter ? parseInt(quarter, 10) : null;

  try {
    // Determine which reps to compute attainment for
    let repIds: string[];
    if (repId) {
      repIds = [repId];
    } else {
      const reps = await prisma.user.findMany({
        where: { role: 'REP', isActive: true },
        select: { id: true },
      });
      repIds = reps.map((r) => r.id);
    }

    const results = await Promise.all(
      repIds.map(async (rid) => {
        const rep = await prisma.user.findUnique({
          where: { id: rid },
          select: { id: true, name: true, email: true },
        });

        if (!rep) return null;

        let target: any = null;
        let dealWhere: any = {
          repId: rid,
          status: { in: ['ACTIVE', 'CLOSED_OUT'] },
          closeYear: yearNum,
        };

        if (quarterNum) {
          // Quarterly attainment
          target = await prisma.target.findFirst({
            where: { repId: rid, year: yearNum, period: 'QUARTERLY', quarter: quarterNum },
          });
          dealWhere.closeQuarter = quarterNum;
        } else {
          // Annual attainment
          target = await prisma.target.findFirst({
            where: { repId: rid, year: yearNum, period: 'ANNUAL' },
          });
          // No quarter filter for annual
        }

        const deals = await prisma.deal.findMany({
          where: dealWhere,
          select: {
            id: true,
            title: true,
            ncv: true,
            contractValue: true,
            status: true,
            closeDate: true,
            closeQuarter: true,
            closeYear: true,
            currency: true,
            account: { select: { id: true, name: true } },
          },
        });

        const actual = deals.reduce((sum, d) => sum + toNum(d.ncv), 0);
        const targetAmount = toNum(target?.amount ?? 0);
        const attainmentPct = targetAmount > 0 ? actual / targetAmount : 0;

        // Find accelerator multiplier based on attainment
        // Look up from the active commission plan
        const now = new Date();
        const activePlan = await prisma.commissionPlan.findFirst({
          where: {
            isDefault: true,
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
          },
          include: {
            accelerators: { orderBy: { minAttainment: 'asc' } },
          },
        });

        let multiplier = 1;
        if (activePlan) {
          for (const acc of activePlan.accelerators) {
            const min = toNum(acc.minAttainment);
            const max = acc.maxAttainment != null ? toNum(acc.maxAttainment) : Infinity;
            if (attainmentPct >= min && attainmentPct < max) {
              multiplier = toNum(acc.multiplier);
              break;
            }
          }
        }

        return {
          repId: rid,
          repName: rep.name,
          repEmail: rep.email,
          year: yearNum,
          quarter: quarterNum,
          target: targetAmount,
          actual,
          attainmentPct: Math.round(attainmentPct * 10000) / 100, // as percentage value
          multiplier,
          dealCount: deals.length,
          deals,
        };
      })
    );

    const validResults = results.filter(Boolean);

    return NextResponse.json({
      data: repId ? (validResults[0] ?? null) : validResults,
      year: yearNum,
      quarter: quarterNum,
    });
  } catch (error) {
    console.error('GET /api/reps/attainment error:', error);
    return NextResponse.json({ error: 'Failed to compute attainment' }, { status: 500 });
  }
}
