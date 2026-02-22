import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, toNum } from '@/lib/utils';

const EDITABLE_STATUSES = ['DRAFT', 'PENDING_APPROVAL'];
const NON_EDITABLE_STATUSES = ['ACTIVE', 'CANCELLED', 'CLOSED_OUT'];

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const { id } = await params;
  const user = session!.user as any;

  try {
    const deal = await prisma.deal.findUnique({
      where: { id },
      include: {
        account: true,
        rep: { select: { id: true, name: true, email: true, role: true } },
        collections: { orderBy: { date: 'desc' } },
        commissions: {
          include: {
            plan: true,
          },
        },
        adjustments: { orderBy: { createdAt: 'desc' } },
        approvals: { orderBy: { createdAt: 'desc' } },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          include: { user: { select: { id: true, name: true, email: true } } },
        },
        milestones: { orderBy: { dueDate: 'asc' } },
      },
    });

    if (!deal) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    // REPs can only view their own deals
    if (user.role === 'REP' && deal.repId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json(deal);
  } catch (error) {
    console.error(`GET /api/deals/${id} error:`, error);
    return NextResponse.json({ error: 'Failed to fetch deal' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const { id } = await params;
  const user = session!.user as any;

  try {
    const existing = await prisma.deal.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    // REPs can only edit their own deals
    if (user.role === 'REP' && existing.repId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Only DRAFT or PENDING_APPROVAL deals can be edited
    if (NON_EDITABLE_STATUSES.includes(existing.status)) {
      return NextResponse.json(
        { error: `Deal in status ${existing.status} cannot be edited` },
        { status: 422 }
      );
    }

    const body = await req.json();
    const {
      title,
      accountId,
      repId,
      contractValue,
      passThrough,
      taxes,
      bidGmPct,
      currency,
      notes,
      paymentScheduleType,
      description,
      closeDate,
      status,
    } = body;

    const financialFields = ['contractValue', 'passThrough', 'taxes'];
    const financialChanged = financialFields.some((f) => body[f] !== undefined);

    const updateData: any = {};

    if (title !== undefined) updateData.title = title;
    if (accountId !== undefined) updateData.accountId = accountId;
    if (repId !== undefined) {
      if (user.role === 'REP') {
        return NextResponse.json({ error: 'REPs cannot change the rep on a deal' }, { status: 403 });
      }
      updateData.repId = repId;
    }
    if (currency !== undefined) updateData.currency = currency;
    if (notes !== undefined) updateData.notes = notes;
    if (paymentScheduleType !== undefined) updateData.paymentScheduleType = paymentScheduleType;
    if (description !== undefined) updateData.description = description;
    if (status !== undefined) {
      // Only allow certain status transitions
      const allowedTransitions: Record<string, string[]> = {
        DRAFT: ['PENDING_APPROVAL'],
        PENDING_APPROVAL: ['DRAFT'],
      };
      if (!allowedTransitions[existing.status]?.includes(status)) {
        return NextResponse.json(
          { error: `Cannot transition deal from ${existing.status} to ${status}` },
          { status: 422 }
        );
      }
      updateData.status = status;
    }

    // Compute NCV if financial fields changed
    const cv = toNum(contractValue !== undefined ? contractValue : existing.contractValue);
    const pt = toNum(passThrough !== undefined ? passThrough : existing.passThrough ?? 0);
    const tx = toNum(taxes !== undefined ? taxes : existing.taxes ?? 0);

    if (contractValue !== undefined) updateData.contractValue = cv;
    if (passThrough !== undefined) updateData.passThrough = pt;
    if (taxes !== undefined) updateData.taxes = tx;
    if (bidGmPct !== undefined) updateData.bidGmPct = toNum(bidGmPct);

    if (financialChanged) {
      updateData.ncv = cv - pt - tx;
    }

    if (closeDate !== undefined) {
      const d = new Date(closeDate);
      updateData.closeDate = d;
      updateData.closeYear = d.getFullYear();
      updateData.closeQuarter = Math.floor(d.getMonth() / 3) + 1;
    }

    const before = { ...existing };
    const updated = await prisma.deal.update({
      where: { id },
      data: updateData,
      include: {
        account: { select: { id: true, name: true } },
        rep: { select: { id: true, name: true, email: true } },
      },
    });

    await createAuditLog({
      entityType: 'Deal',
      entityId: id,
      action: 'UPDATE',
      userId: user.id,
      before,
      after: updated,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error(`PATCH /api/deals/${id} error:`, error);
    return NextResponse.json({ error: 'Failed to update deal' }, { status: 500 });
  }
}
