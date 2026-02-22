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
  const year = searchParams.get('year');
  const period = searchParams.get('period');
  const quarter = searchParams.get('quarter');

  const where: any = {};

  // REPs can only see their own targets
  if (user.role === 'REP') {
    where.repId = user.id;
  } else if (repId) {
    where.repId = repId;
  }

  if (year) where.year = parseInt(year, 10);
  if (period) where.period = period;
  if (quarter) where.quarter = parseInt(quarter, 10);

  try {
    const targets = await prisma.target.findMany({
      where,
      orderBy: [{ year: 'desc' }, { quarter: 'asc' }],
      include: {
        rep: { select: { id: true, name: true, email: true } },
      },
    });

    return NextResponse.json({ data: targets });
  } catch (error) {
    console.error('GET /api/targets error:', error);
    return NextResponse.json({ error: 'Failed to fetch targets' }, { status: 500 });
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
    const { repId, period, year, quarter, amount } = body;

    if (!repId) return NextResponse.json({ error: 'repId is required' }, { status: 400 });
    if (!period) return NextResponse.json({ error: 'period is required' }, { status: 400 });
    if (!['QUARTERLY', 'ANNUAL'].includes(period)) {
      return NextResponse.json({ error: 'period must be QUARTERLY or ANNUAL' }, { status: 400 });
    }
    if (!year) return NextResponse.json({ error: 'year is required' }, { status: 400 });
    if (period === 'QUARTERLY' && !quarter) {
      return NextResponse.json({ error: 'quarter is required for QUARTERLY period' }, { status: 400 });
    }
    if (amount === undefined || amount === null) {
      return NextResponse.json({ error: 'amount is required' }, { status: 400 });
    }

    const repExists = await prisma.user.findUnique({ where: { id: repId } });
    if (!repExists) {
      return NextResponse.json({ error: 'Rep not found' }, { status: 404 });
    }

    // Upsert: update if exists, create if not
    const upsertWhere: any = {
      repId_year_period: {
        repId,
        year: parseInt(year, 10),
        period,
      },
    };

    // For quarterly, we need a different unique key
    let target;
    const targetData = {
      repId,
      period,
      year: parseInt(year, 10),
      quarter: quarter ? parseInt(quarter, 10) : null,
      amount: toNum(amount),
    };

    if (period === 'QUARTERLY') {
      // Try to find existing
      const existing = await prisma.target.findFirst({
        where: {
          repId,
          year: parseInt(year, 10),
          period: 'QUARTERLY',
          quarter: parseInt(quarter, 10),
        },
      });

      if (existing) {
        target = await prisma.target.update({
          where: { id: existing.id },
          data: { amount: toNum(amount) },
          include: { rep: { select: { id: true, name: true, email: true } } },
        });
      } else {
        target = await prisma.target.create({
          data: targetData,
          include: { rep: { select: { id: true, name: true, email: true } } },
        });
      }
    } else {
      // ANNUAL: upsert by repId + year + period
      const existing = await prisma.target.findFirst({
        where: { repId, year: parseInt(year, 10), period: 'ANNUAL' },
      });

      if (existing) {
        target = await prisma.target.update({
          where: { id: existing.id },
          data: { amount: toNum(amount) },
          include: { rep: { select: { id: true, name: true, email: true } } },
        });
      } else {
        target = await prisma.target.create({
          data: targetData,
          include: { rep: { select: { id: true, name: true, email: true } } },
        });
      }
    }

    await createAuditLog({
      entityType: 'Target',
      entityId: target.id,
      action: 'UPSERT',
      userId: user.id,
      after: target,
    });

    return NextResponse.json(target, { status: 201 });
  } catch (error) {
    console.error('POST /api/targets error:', error);
    return NextResponse.json({ error: 'Failed to create/update target' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE', 'SALES_OPS']);
  if (roleError) return roleError;

  const user = session!.user as any;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ error: 'id query parameter is required' }, { status: 400 });
  }

  try {
    const target = await prisma.target.findUnique({ where: { id } });
    if (!target) {
      return NextResponse.json({ error: 'Target not found' }, { status: 404 });
    }

    await prisma.target.delete({ where: { id } });

    await createAuditLog({
      entityType: 'Target',
      entityId: id,
      action: 'DELETE',
      userId: user.id,
      before: target,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/targets error:', error);
    return NextResponse.json({ error: 'Failed to delete target' }, { status: 500 });
  }
}
