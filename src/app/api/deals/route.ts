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

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status');
  const repId = searchParams.get('repId');
  const accountId = searchParams.get('accountId');
  const search = searchParams.get('search');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
  const skip = (page - 1) * limit;

  const user = session!.user as any;
  const where: any = {};

  // REPs can only see their own deals
  if (user.role === 'REP') {
    where.repId = user.id;
  } else {
    if (repId) where.repId = repId;
  }

  if (status) where.status = status;
  if (accountId) where.accountId = accountId;
  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
      { account: { name: { contains: search, mode: 'insensitive' } } },
    ];
  }

  try {
    const [deals, total] = await Promise.all([
      prisma.deal.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          account: { select: { id: true, name: true } },
          rep: { select: { id: true, name: true, email: true } },
          _count: { select: { collections: true, commissions: true } },
        },
      }),
      prisma.deal.count({ where }),
    ]);

    return NextResponse.json({
      data: deals,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('GET /api/deals error:', error);
    return NextResponse.json({ error: 'Failed to fetch deals' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const user = session!.user as any;

  try {
    const body = await req.json();
    const {
      title,
      accountId,
      repId,
      contractValue,
      passThrough,
      taxes,
      bidGmPct,
      currency = 'QAR',
      notes,
      paymentScheduleType,
      description,
      closeDate,
    } = body;

    // Validate required fields
    if (!title) return NextResponse.json({ error: 'title is required' }, { status: 400 });
    if (!accountId) return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
    if (!repId) return NextResponse.json({ error: 'repId is required' }, { status: 400 });
    if (contractValue === undefined || contractValue === null)
      return NextResponse.json({ error: 'contractValue is required' }, { status: 400 });
    if (bidGmPct === undefined || bidGmPct === null)
      return NextResponse.json({ error: 'bidGmPct is required' }, { status: 400 });

    // REPs can only create deals for themselves
    if (user.role === 'REP' && repId !== user.id) {
      return NextResponse.json({ error: 'REPs can only create deals for themselves' }, { status: 403 });
    }

    const cv = toNum(contractValue);
    const pt = toNum(passThrough ?? 0);
    const tx = toNum(taxes ?? 0);
    // NCV = contractValue - passThrough - taxes
    const ncv = cv - pt - tx;

    let closeQuarter: number | undefined;
    let closeYear: number | undefined;
    if (closeDate) {
      const d = new Date(closeDate);
      closeYear = d.getFullYear();
      closeQuarter = Math.floor(d.getMonth() / 3) + 1;
    }

    const deal = await prisma.deal.create({
      data: {
        title,
        accountId,
        repId,
        contractValue: cv,
        passThrough: pt,
        taxes: tx,
        ncv,
        bidGmPct: toNum(bidGmPct),
        currency,
        notes,
        paymentScheduleType,
        description,
        status: 'DRAFT',
        closeDate: closeDate ? new Date(closeDate) : undefined,
        closeQuarter,
        closeYear,
      },
      include: {
        account: { select: { id: true, name: true } },
        rep: { select: { id: true, name: true, email: true } },
      },
    });

    await createAuditLog({
      entityType: 'Deal',
      entityId: deal.id,
      action: 'CREATE',
      userId: user.id,
      after: deal,
    });

    return NextResponse.json(deal, { status: 201 });
  } catch (error) {
    console.error('POST /api/deals error:', error);
    return NextResponse.json({ error: 'Failed to create deal' }, { status: 500 });
  }
}
