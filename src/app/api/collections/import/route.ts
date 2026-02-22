import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole, toNum } from '@/lib/utils';
import { randomUUID } from 'crypto';

interface CSVRow {
  deal_id?: string;
  date?: string;
  amount?: string;
  method?: string;
  reference?: string;
  invoice_ref?: string;
  notes?: string;
}

function parseCSV(text: string): CSVRow[] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''));
  const rows: CSVRow[] = [];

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
      // Accept raw CSV text as request body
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
    const errors: Array<{ row: number; error: string; data?: CSVRow }> = [];
    const createdCollections: any[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2; // +2 because row 1 is headers, display is 1-indexed

      // Validate required fields
      if (!row.deal_id) {
        errors.push({ row: rowNum, error: 'deal_id is required', data: row });
        skipped++;
        continue;
      }
      if (!row.date) {
        errors.push({ row: rowNum, error: 'date is required', data: row });
        skipped++;
        continue;
      }
      if (!row.amount) {
        errors.push({ row: rowNum, error: 'amount is required', data: row });
        skipped++;
        continue;
      }

      const amount = toNum(row.amount);
      if (isNaN(amount) || amount <= 0) {
        errors.push({ row: rowNum, error: `Invalid amount: ${row.amount}`, data: row });
        skipped++;
        continue;
      }

      const date = new Date(row.date);
      if (isNaN(date.getTime())) {
        errors.push({ row: rowNum, error: `Invalid date: ${row.date}`, data: row });
        skipped++;
        continue;
      }

      // Validate deal exists and is ACTIVE or CLOSED_OUT
      const deal = await prisma.deal.findUnique({ where: { id: row.deal_id } });
      if (!deal) {
        errors.push({ row: rowNum, error: `Deal not found: ${row.deal_id}`, data: row });
        skipped++;
        continue;
      }

      if (!['ACTIVE', 'CLOSED_OUT'].includes(deal.status)) {
        errors.push({
          row: rowNum,
          error: `Deal ${row.deal_id} is in status ${deal.status}, not ACTIVE or CLOSED_OUT`,
          data: row,
        });
        skipped++;
        continue;
      }

      try {
        const collection = await prisma.collection.create({
          data: {
            dealId: row.deal_id,
            date,
            amount,
            method: row.method || null,
            reference: row.reference || null,
            invoiceRef: row.invoice_ref || null,
            notes: row.notes || null,
            importBatchId,
          },
        });
        createdCollections.push(collection);
        imported++;
      } catch (err) {
        errors.push({ row: rowNum, error: `Failed to create collection: ${err}`, data: row });
        skipped++;
      }
    }

    // Update commission calculations for affected deals
    const affectedDealIds = [...new Set(createdCollections.map((c) => c.dealId))];
    for (const dealId of affectedDealIds) {
      const deal = await prisma.deal.findUnique({
        where: { id: dealId },
        include: { commissions: { where: { isActive: true }, take: 1 } },
      });
      if (deal?.commissions.length) {
        const activeCalc = deal.commissions[0];
        const allCollections = await prisma.collection.findMany({ where: { dealId } });
        const totalCollected = allCollections.reduce((sum, c) => sum + toNum(c.amount), 0);
        const ncv = toNum(deal.ncv);
        const collectionPct = ncv > 0 ? Math.min(totalCollected / ncv, 1) : 0;
        const postCollPayable = toNum(activeCalc.postCollAmount) * collectionPct;

        await prisma.commissionCalculation.update({
          where: { id: activeCalc.id },
          data: { collectionPct, postCollPayable, totalCollected },
        });
      }
    }

    await createAuditLog({
      entityType: 'CollectionImport',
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
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/collections/import error:', error);
    return NextResponse.json({ error: 'Failed to import collections' }, { status: 500 });
  }
}
