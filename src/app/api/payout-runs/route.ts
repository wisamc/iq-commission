import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole } from '@/lib/utils';

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE', 'SALES_OPS']);
  if (roleError) return roleError;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
  const skip = (page - 1) * limit;

  const where: any = {};
  if (status) where.status = status;

  try {
    const [runs, total] = await Promise.all([
      prisma.payoutRun.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          approvedBy: { select: { id: true, name: true, email: true } },
          _count: { select: { items: true } },
        },
      }),
      prisma.payoutRun.count({ where }),
    ]);

    return NextResponse.json({
      data: runs,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('GET /api/payout-runs error:', error);
    return NextResponse.json({ error: 'Failed to fetch payout runs' }, { status: 500 });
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
    const { periodMonth, periodYear, notes } = body;

    if (!periodMonth) return NextResponse.json({ error: 'periodMonth is required' }, { status: 400 });
    if (!periodYear) return NextResponse.json({ error: 'periodYear is required' }, { status: 400 });

    const month = parseInt(periodMonth, 10);
    const year = parseInt(periodYear, 10);

    if (month < 1 || month > 12) {
      return NextResponse.json({ error: 'periodMonth must be between 1 and 12' }, { status: 400 });
    }

    const run = await prisma.payoutRun.create({
      data: {
        periodMonth: month,
        periodYear: year,
        notes,
        status: 'DRAFT',
        totalAmount: 0,
        createdById: user.id,
      },
      include: {
        _count: { select: { items: true } },
      },
    });

    await createAuditLog({
      entityType: 'PayoutRun',
      entityId: run.id,
      action: 'CREATE',
      userId: user.id,
      after: run,
    });

    return NextResponse.json(run, { status: 201 });
  } catch (error) {
    console.error('POST /api/payout-runs error:', error);
    return NextResponse.json({ error: 'Failed to create payout run' }, { status: 500 });
  }
}
