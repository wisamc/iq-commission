import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { requireAuth, toNum, getQuarter } from '@/lib/utils';

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const user = session!.user as any;

  // REPs see their own data; others see all (or filtered by repId if provided)
  const { searchParams } = new URL(req.url);
  const filterRepId = searchParams.get('repId');

  const dealRepFilter: any =
    user.role === 'REP'
      ? { repId: user.id }
      : filterRepId
      ? { repId: filterRepId }
      : {};

  try {
    const now = new Date();
    const { quarter: currentQuarter, year: currentYear } = getQuarter(now);

    // 1. Total bookings (sum contractValue of ACTIVE+CLOSED_OUT)
    const bookingsAgg = await prisma.deal.aggregate({
      where: { ...dealRepFilter, status: { in: ['ACTIVE', 'CLOSED_OUT'] } },
      _sum: { contractValue: true },
    });
    const totalBookings = toNum(bookingsAgg._sum.contractValue ?? 0);

    // 2. Total NCV
    const ncvAgg = await prisma.deal.aggregate({
      where: { ...dealRepFilter, status: { in: ['ACTIVE', 'CLOSED_OUT'] } },
      _sum: { ncv: true },
    });
    const totalNcv = toNum(ncvAgg._sum.ncv ?? 0);

    // 3. Total collected
    const collectionAgg = await prisma.collection.aggregate({
      where: dealRepFilter.repId
        ? { deal: { repId: dealRepFilter.repId } }
        : {},
      _sum: { amount: true },
    });
    const totalCollected = toNum(collectionAgg._sum.amount ?? 0);

    // 4. Total commission earned (sum of totalCommission from active calculations)
    const commissionAgg = await prisma.commissionCalculation.aggregate({
      where: {
        isActive: true,
        ...(dealRepFilter.repId ? { repId: dealRepFilter.repId } : {}),
        deal: { status: { in: ['ACTIVE', 'CLOSED_OUT'] } },
      },
      _sum: { totalCommission: true },
    });
    const totalCommissionEarned = toNum(commissionAgg._sum.totalCommission ?? 0);

    // 5. Total upfront paid (sum of UPFRONT PayoutItems in LOCKED runs)
    const upfrontPaidAgg = await prisma.payoutItem.aggregate({
      where: {
        type: 'UPFRONT',
        run: { status: 'LOCKED' },
        ...(dealRepFilter.repId ? { repId: dealRepFilter.repId } : {}),
      },
      _sum: { amount: true },
    });
    const totalUpfrontPaid = toNum(upfrontPaidAgg._sum.amount ?? 0);

    // Post-collection paid
    const postCollPaidAgg = await prisma.payoutItem.aggregate({
      where: {
        type: 'POST_COLLECTION',
        run: { status: 'LOCKED' },
        ...(dealRepFilter.repId ? { repId: dealRepFilter.repId } : {}),
      },
      _sum: { amount: true },
    });
    const totalPostCollPaid = toNum(postCollPaidAgg._sum.amount ?? 0);
    const totalPaid = totalUpfrontPaid + totalPostCollPaid;

    // 6. Pending commissions (total payable minus total paid)
    const pendingCommissions = Math.max(0, totalCommissionEarned - totalPaid);

    // 7. Deal counts by status
    const dealCountsByStatus = await prisma.deal.groupBy({
      by: ['status'],
      where: dealRepFilter,
      _count: { id: true },
    });
    const dealCounts: Record<string, number> = {};
    for (const group of dealCountsByStatus) {
      dealCounts[group.status] = group._count.id;
    }

    // 8. Recent collections (last 10)
    const recentCollections = await prisma.collection.findMany({
      where: dealRepFilter.repId ? { deal: { repId: dealRepFilter.repId } } : {},
      orderBy: { date: 'desc' },
      take: 10,
      include: {
        deal: {
          select: {
            id: true,
            title: true,
            currency: true,
            ncv: true,
            rep: { select: { id: true, name: true } },
            account: { select: { id: true, name: true } },
          },
        },
      },
    });

    // 9. Aging: deals with active collection but not fully collected, sorted by days since last collection
    const activeDeals = await prisma.deal.findMany({
      where: {
        ...dealRepFilter,
        status: { in: ['ACTIVE', 'CLOSED_OUT'] },
      },
      include: {
        collections: { orderBy: { date: 'desc' } },
        commissions: { where: { isActive: true }, take: 1 },
        account: { select: { id: true, name: true } },
        rep: { select: { id: true, name: true } },
      },
    });

    const agingDeals = activeDeals
      .map((deal) => {
        const totalCollectedForDeal = deal.collections.reduce((sum, c) => sum + toNum(c.amount), 0);
        const ncv = toNum(deal.ncv);
        const collectionPct = ncv > 0 ? totalCollectedForDeal / ncv : 0;
        const lastCollection = deal.collections[0];
        const daysSinceLastCollection = lastCollection
          ? Math.floor((now.getTime() - new Date(lastCollection.date).getTime()) / (1000 * 60 * 60 * 24))
          : null;
        return {
          dealId: deal.id,
          title: deal.title,
          account: deal.account,
          rep: deal.rep,
          ncv,
          totalCollected: totalCollectedForDeal,
          collectionPct: Math.round(collectionPct * 10000) / 100, // as percentage
          lastCollectionDate: lastCollection?.date ?? null,
          daysSinceLastCollection,
          currency: deal.currency,
        };
      })
      .filter((d) => d.collectionPct < 100)
      .sort((a, b) => (b.daysSinceLastCollection ?? 9999) - (a.daysSinceLastCollection ?? 9999));

    // 10. Attainment summary per rep for current quarter
    const repsForAttainment =
      user.role === 'REP'
        ? [user.id]
        : filterRepId
        ? [filterRepId]
        : (
            await prisma.user.findMany({
              where: { role: 'REP', isActive: true },
              select: { id: true },
            })
          ).map((r) => r.id);

    const attainmentSummary = await Promise.all(
      repsForAttainment.map(async (repId: string) => {
        const [rep, target, dealsInQuarter] = await Promise.all([
          prisma.user.findUnique({
            where: { id: repId },
            select: { id: true, name: true, email: true },
          }),
          prisma.target.findFirst({
            where: { repId, year: currentYear, period: 'QUARTERLY', quarter: currentQuarter },
          }),
          prisma.deal.findMany({
            where: {
              repId,
              status: { in: ['ACTIVE', 'CLOSED_OUT'] },
              closeYear: currentYear,
              closeQuarter: currentQuarter,
            },
            select: { id: true, title: true, ncv: true, status: true },
          }),
        ]);

        const actual = dealsInQuarter.reduce((sum, d) => sum + toNum(d.ncv), 0);
        const targetAmount = toNum(target?.amount ?? 0);
        const attainmentPct = targetAmount > 0 ? actual / targetAmount : 0;

        return {
          repId,
          repName: rep?.name,
          repEmail: rep?.email,
          target: targetAmount,
          actual,
          attainmentPct: Math.round(attainmentPct * 10000) / 100,
          quarter: currentQuarter,
          year: currentYear,
          deals: dealsInQuarter,
        };
      })
    );

    return NextResponse.json({
      totalBookings,
      totalNcv,
      totalCollected,
      totalCommissionEarned,
      totalUpfrontPaid,
      totalPostCollPaid,
      totalPaid,
      pendingCommissions,
      dealCounts,
      recentCollections,
      agingDeals,
      attainmentSummary,
      currentQuarter,
      currentYear,
    });
  } catch (error) {
    console.error('GET /api/dashboard error:', error);
    return NextResponse.json({ error: 'Failed to fetch dashboard data' }, { status: 500 });
  }
}
