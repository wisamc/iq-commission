import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole, toNum } from '@/lib/utils';
import { randomUUID } from 'crypto';

interface DealCSVRow {
  title?: string;
  account_name?: string;
  rep_email?: string;
  contract_value?: string;
  pass_through?: string;
  taxes?: string;
  cogs?: string;
  bid_gm_pct?: string;
  close_date?: string;
  currency?: string;
  notes?: string;
  payment_schedule_type?: string;
  description?: string;
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

function parseCSV(text: string): DealCSVRow[] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0]
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/^"|"$/g, '').replace(/\s+/g, '_'));

  const rows: DealCSVRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    const row: any = {};
    headers.forEach((header, idx) => {
      row[header] = values[idx]?.trim().replace(/^"|"$/g, '') ?? '';
    });
    rows.push(row);
  }

  return rows;
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE', 'SALES_OPS']);
  if (roleError) return roleError;

  const user = session!.user as any;

  try {
    let csvText: string;

    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      if (!file || typeof file === 'string') {
        return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
      }
      csvText = await (file as File).text();
    } else {
      csvText = await req.text();
    }

    if (!csvText || !csvText.trim()) {
      return NextResponse.json({ error: 'Empty CSV data' }, { status: 400 });
    }

    const rows = parseCSV(csvText);
    if (rows.length === 0) {
      return NextResponse.json({ error: 'No data rows found in CSV' }, { status: 400 });
    }

    const importBatchId = randomUUID();
    let imported = 0;
    let skipped = 0;
    const errors: Array<{ row: number; error: string; data?: DealCSVRow }> = [];
    const createdDeals: any[] = [];

    // Cache accounts and reps to reduce DB calls
    const accountCache: Record<string, string> = {};
    const repCache: Record<string, string | null> = {};

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      // Validate required fields
      if (!row.title) {
        errors.push({ row: rowNum, error: 'title is required', data: row });
        skipped++;
        continue;
      }
      if (!row.account_name) {
        errors.push({ row: rowNum, error: 'account_name is required', data: row });
        skipped++;
        continue;
      }
      if (!row.rep_email) {
        errors.push({ row: rowNum, error: 'rep_email is required', data: row });
        skipped++;
        continue;
      }
      if (!row.contract_value) {
        errors.push({ row: rowNum, error: 'contract_value is required', data: row });
        skipped++;
        continue;
      }

      const contractValue = toNum(row.contract_value);
      if (isNaN(contractValue)) {
        errors.push({ row: rowNum, error: `Invalid contract_value: ${row.contract_value}`, data: row });
        skipped++;
        continue;
      }

      const bidGmPct = row.bid_gm_pct ? toNum(row.bid_gm_pct) : 0;
      if (row.bid_gm_pct && isNaN(bidGmPct)) {
        errors.push({ row: rowNum, error: `Invalid bid_gm_pct: ${row.bid_gm_pct}`, data: row });
        skipped++;
        continue;
      }

      // Look up or create account
      let accountId: string;
      const accountName = row.account_name.trim();

      if (accountCache[accountName]) {
        accountId = accountCache[accountName];
      } else {
        let account = await prisma.account.findFirst({
          where: { name: { equals: accountName, mode: 'insensitive' } },
        });

        if (!account) {
          account = await prisma.account.create({
            data: { name: accountName },
          });
        }

        accountCache[accountName] = account.id;
        accountId = account.id;
      }

      // Look up rep by email
      const repEmail = row.rep_email.trim().toLowerCase();
      let repId: string | null;

      if (repCache[repEmail] !== undefined) {
        repId = repCache[repEmail];
      } else {
        const rep = await prisma.user.findUnique({
          where: { email: repEmail },
          select: { id: true },
        });
        repId = rep?.id ?? null;
        repCache[repEmail] = repId;
      }

      if (!repId) {
        errors.push({ row: rowNum, error: `Rep not found with email: ${repEmail}`, data: row });
        skipped++;
        continue;
      }

      // Parse close date
      let closeDate: Date | undefined;
      let closeQuarter: number | undefined;
      let closeYear: number | undefined;

      if (row.close_date) {
        const d = new Date(row.close_date);
        if (isNaN(d.getTime())) {
          errors.push({ row: rowNum, error: `Invalid close_date: ${row.close_date}`, data: row });
          skipped++;
          continue;
        }
        closeDate = d;
        closeYear = d.getFullYear();
        closeQuarter = Math.floor(d.getMonth() / 3) + 1;
      }

      const passThrough = row.pass_through ? toNum(row.pass_through) : 0;
      const taxes = row.taxes ? toNum(row.taxes) : 0;
      const ncv = contractValue - passThrough - taxes;
      const currency = row.currency || 'QAR';

      try {
        const deal = await prisma.deal.create({
          data: {
            title: row.title.trim(),
            accountId,
            repId,
            contractValue,
            passThrough,
            taxes,
            ncv,
            bidGmPct,
            currency,
            notes: row.notes || null,
            description: row.description || null,
            paymentScheduleType: row.payment_schedule_type || null,
            status: 'DRAFT',
            closeDate,
            closeQuarter,
            closeYear,
            importBatchId,
          },
          include: {
            account: { select: { id: true, name: true } },
            rep: { select: { id: true, name: true, email: true } },
          },
        });

        createdDeals.push(deal);
        imported++;
      } catch (err) {
        errors.push({ row: rowNum, error: `Failed to create deal: ${err}`, data: row });
        skipped++;
      }
    }

    await createAuditLog({
      entityType: 'DealImport',
      entityId: importBatchId,
      action: 'IMPORT',
      userId: user.id,
      after: { importBatchId, imported, skipped, totalRows: rows.length },
    });

    return NextResponse.json(
      {
        importBatchId,
        imported,
        skipped,
        total: rows.length,
        errors,
        deals: createdDeals,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/import/deals error:', error);
    return NextResponse.json({ error: 'Failed to import deals' }, { status: 500 });
  }
}
