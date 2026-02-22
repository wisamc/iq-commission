import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { requireAuth, requireRole } from '@/lib/utils';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE', 'SALES_OPS']);
  if (roleError) return roleError;

  const { id } = await params;

  try {
    const run = await prisma.payoutRun.findUnique({
      where: { id },
      include: {
        approvedBy: { select: { id: true, name: true, email: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            deal: {
              select: {
                id: true,
                title: true,
                currency: true,
                account: { select: { id: true, name: true } },
              },
            },
            rep: { select: { id: true, name: true, email: true } },
            adjustment: { select: { id: true, type: true, description: true } },
          },
          orderBy: [{ rep: { name: 'asc' } }, { type: 'asc' }],
        },
      },
    });

    if (!run) {
      return NextResponse.json({ error: 'Payout run not found' }, { status: 404 });
    }

    // Group items by rep
    const itemsByRep: Record<string, { rep: any; items: any[]; subtotal: number }> = {};
    for (const item of run.items) {
      const repId = item.repId;
      if (!itemsByRep[repId]) {
        itemsByRep[repId] = {
          rep: item.rep,
          items: [],
          subtotal: 0,
        };
      }
      itemsByRep[repId].items.push(item);
      itemsByRep[repId].subtotal += Number(item.amount);
    }

    return NextResponse.json({
      ...run,
      itemsByRep: Object.values(itemsByRep),
    });
  } catch (error) {
    console.error(`GET /api/payout-runs/${id} error:`, error);
    return NextResponse.json({ error: 'Failed to fetch payout run' }, { status: 500 });
  }
}
