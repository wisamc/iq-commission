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

  const user = session!.user as any;
  const { searchParams } = new URL(req.url);
  const repId = searchParams.get('repId');
  const dealId = searchParams.get('dealId');
  const status = searchParams.get('status');
  const type = searchParams.get('type');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
  const skip = (page - 1) * limit;

  const where: any = {};

  // REPs can only see their own adjustments
  if (user.role === 'REP') {
    where.repId = user.id;
  } else if (repId) {
    where.repId = repId;
  }

  if (dealId) where.dealId = dealId;
  if (status) where.status = status;
  if (type) where.type = type;

  try {
    const [adjustments, total] = await Promise.all([
      prisma.adjustment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          deal: { select: { id: true, title: true } },
          rep: { select: { id: true, name: true, email: true } },
          approvedBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.adjustment.count({ where }),
    ]);

    return NextResponse.json({
      data: adjustments,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('GET /api/adjustments error:', error);
    return NextResponse.json({ error: 'Failed to fetch adjustments' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE', 'SALES_OPS']);
  if (roleError) return roleError;

  const user = session!.user as any;

  try {
    const body = await req.json();
    const { dealId, repId, type, amount, description, notes } = body;

    if (!dealId) return NextResponse.json({ error: 'dealId is required' }, { status: 400 });
    if (!repId) return NextResponse.json({ error: 'repId is required' }, { status: 400 });
    if (!type) return NextResponse.json({ error: 'type is required' }, { status: 400 });
    if (amount === undefined || amount === null) {
      return NextResponse.json({ error: 'amount is required' }, { status: 400 });
    }

    const deal = await prisma.deal.findUnique({ where: { id: dealId } });
    if (!deal) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    const repExists = await prisma.user.findUnique({ where: { id: repId } });
    if (!repExists) {
      return NextResponse.json({ error: 'Rep not found' }, { status: 404 });
    }

    const adjustment = await prisma.adjustment.create({
      data: {
        dealId,
        repId,
        type,
        amount: toNum(amount),
        description,
        notes,
        status: 'PENDING',
        createdById: user.id,
      },
      include: {
        deal: { select: { id: true, title: true } },
        rep: { select: { id: true, name: true, email: true } },
      },
    });

    await createAuditLog({
      entityType: 'Adjustment',
      entityId: adjustment.id,
      action: 'CREATE',
      userId: user.id,
      after: adjustment,
    });

    return NextResponse.json(adjustment, { status: 201 });
  } catch (error) {
    console.error('POST /api/adjustments error:', error);
    return NextResponse.json({ error: 'Failed to create adjustment' }, { status: 500 });
  }
}
