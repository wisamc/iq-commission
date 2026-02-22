import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, toNum } from '@/lib/utils';

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const user = session!.user as any;
  const { searchParams } = new URL(req.url);
  const dealId = searchParams.get('dealId');
  const repId = searchParams.get('repId');
  const dateFrom = searchParams.get('dateFrom');
  const dateTo = searchParams.get('dateTo');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
  const skip = (page - 1) * limit;

  const where: any = {};

  // REPs can only see collections on their own deals
  if (user.role === 'REP') {
    where.deal = { repId: user.id };
  } else {
    if (repId) where.deal = { repId };
  }

  if (dealId) where.dealId = dealId;
  if (dateFrom || dateTo) {
    where.date = {};
    if (dateFrom) where.date.gte = new Date(dateFrom);
    if (dateTo) where.date.lte = new Date(dateTo);
  }

  try {
    const [collections, total] = await Promise.all([
      prisma.collection.findMany({
        where,
        skip,
        take: limit,
        orderBy: { date: 'desc' },
        include: {
          deal: {
            select: {
              id: true,
              title: true,
              ncv: true,
              currency: true,
              rep: { select: { id: true, name: true, email: true } },
              account: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.collection.count({ where }),
    ]);

    return NextResponse.json({
      data: collections,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('GET /api/collections error:', error);
    return NextResponse.json({ error: 'Failed to fetch collections' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const user = session!.user as any;

  try {
    const body = await req.json();
    const { dealId, date, amount, method, reference, invoiceRef, notes } = body;

    if (!dealId) return NextResponse.json({ error: 'dealId is required' }, { status: 400 });
    if (!date) return NextResponse.json({ error: 'date is required' }, { status: 400 });
    if (amount === undefined || amount === null)
      return NextResponse.json({ error: 'amount is required' }, { status: 400 });

    const deal = await prisma.deal.findUnique({
      where: { id: dealId },
      include: { commissions: { where: { isActive: true }, take: 1 } },
    });

    if (!deal) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    if (!['ACTIVE', 'CLOSED_OUT'].includes(deal.status)) {
      return NextResponse.json(
        { error: 'Collections can only be added to ACTIVE or CLOSED_OUT deals' },
        { status: 422 }
      );
    }

    // REPs can only add collections to their own deals
    if (user.role === 'REP' && deal.repId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const collectionAmount = toNum(amount);

    const collection = await prisma.collection.create({
      data: {
        dealId,
        date: new Date(date),
        amount: collectionAmount,
        method,
        reference,
        invoiceRef,
        notes,
      },
      include: {
        deal: {
          select: {
            id: true,
            title: true,
            ncv: true,
            currency: true,
          },
        },
      },
    });

    // Recompute post-collection commission payable for reporting
    if (deal.commissions.length > 0) {
      const activeCalc = deal.commissions[0];
      const allCollections = await prisma.collection.findMany({ where: { dealId } });
      const totalCollected = allCollections.reduce((sum, c) => sum + toNum(c.amount), 0);
      const ncv = toNum(deal.ncv);
      const collectionPct = ncv > 0 ? Math.min(totalCollected / ncv, 1) : 0;
      const postCollPayable = toNum(activeCalc.postCollAmount) * collectionPct;

      await prisma.commissionCalculation.update({
        where: { id: activeCalc.id },
        data: {
          collectionPct,
          postCollPayable,
          totalCollected,
        },
      });
    }

    await createAuditLog({
      entityType: 'Collection',
      entityId: collection.id,
      action: 'CREATE',
      userId: user.id,
      after: collection,
    });

    return NextResponse.json(collection, { status: 201 });
  } catch (error) {
    console.error('POST /api/collections error:', error);
    return NextResponse.json({ error: 'Failed to create collection' }, { status: 500 });
  }
}
