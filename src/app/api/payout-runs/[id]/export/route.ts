import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { requireAuth, requireRole } from '@/lib/utils';

function escapeCSVField(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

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
          orderBy: [{ rep: { name: 'asc' } }, { type: 'asc' }, { deal: { title: 'asc' } }],
        },
      },
    });

    if (!run) {
      return NextResponse.json({ error: 'Payout run not found' }, { status: 404 });
    }

    const headers = [
      'rep_name',
      'rep_email',
      'deal_title',
      'account_name',
      'type',
      'description',
      'amount',
      'currency',
    ];

    const rows = run.items.map((item) => [
      escapeCSVField(item.rep.name),
      escapeCSVField(item.rep.email),
      escapeCSVField(item.deal?.title),
      escapeCSVField(item.deal?.account?.name),
      escapeCSVField(item.type),
      escapeCSVField(item.description),
      escapeCSVField(Number(item.amount).toFixed(2)),
      escapeCSVField(item.deal?.currency || 'QAR'),
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.join(',')),
    ].join('\r\n');

    const filename = `payout-run-${run.periodYear}-${String(run.periodMonth).padStart(2, '0')}-${id.slice(0, 8)}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error(`GET /api/payout-runs/${id}/export error:`, error);
    return NextResponse.json({ error: 'Failed to export payout run' }, { status: 500 });
  }
}
