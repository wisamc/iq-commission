import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth } from '@/lib/utils';

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get('search');
  const industry = searchParams.get('industry');
  const country = searchParams.get('country');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
  const skip = (page - 1) * limit;

  const where: any = {};
  if (industry) where.industry = industry;
  if (country) where.country = country;
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { industry: { contains: search, mode: 'insensitive' } },
    ];
  }

  try {
    const [accounts, total] = await Promise.all([
      prisma.account.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { deals: true } },
        },
      }),
      prisma.account.count({ where }),
    ]);

    return NextResponse.json({
      data: accounts,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('GET /api/accounts error:', error);
    return NextResponse.json({ error: 'Failed to fetch accounts' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const user = session!.user as any;

  try {
    const body = await req.json();
    const { name, industry, country, notes } = body;

    if (!name) return NextResponse.json({ error: 'name is required' }, { status: 400 });

    // Check for duplicate name
    const existing = await prisma.account.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) {
      return NextResponse.json({ error: 'An account with this name already exists', account: existing }, { status: 409 });
    }

    const account = await prisma.account.create({
      data: {
        name,
        industry,
        country,
        notes,
      },
      include: {
        _count: { select: { deals: true } },
      },
    });

    await createAuditLog({
      entityType: 'Account',
      entityId: account.id,
      action: 'CREATE',
      userId: user.id,
      after: account,
    });

    return NextResponse.json(account, { status: 201 });
  } catch (error) {
    console.error('POST /api/accounts error:', error);
    return NextResponse.json({ error: 'Failed to create account' }, { status: 500 });
  }
}
