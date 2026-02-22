import { clsx, type ClassValue } from 'clsx';
import { getServerSession } from 'next-auth';
import { authOptions } from './auth';
import { NextResponse } from 'next/server';
import { UserRole } from '@prisma/client';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/**
 * Synchronous auth guard — pass the already-fetched session.
 * Returns a 401 NextResponse if not authenticated, or null if OK.
 */
export function requireAuth(session: any): NextResponse | null {
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

/**
 * Synchronous role guard — pass the already-fetched session.
 * Returns a 403 NextResponse if role not allowed, or null if OK.
 */
export function requireRole(session: any, allowedRoles: string[]): NextResponse | null {
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userRole = (session.user as any).role as string;
  if (!allowedRoles.includes(userRole)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  return null;
}

/** Convert Prisma Decimal / string / number to JS number */
export function toNum(val: any): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return val;
  return Number(val.toString());
}

/** Get quarter (1–4) from a Date */
export function getQuarter(date: Date): number {
  return Math.floor(date.getMonth() / 3) + 1;
}

/** Format as QAR currency string */
export function formatQAR(amount: number): string {
  return new Intl.NumberFormat('en-QA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Format fraction as percentage string */
export function formatPct(fraction: number, decimals = 1): string {
  return `${(fraction * 100).toFixed(decimals)}%`;
}

/** Simple pagination helper */
export function paginate(page: number, limit: number) {
  const p = Math.max(1, page);
  const l = Math.min(100, Math.max(1, limit));
  return { skip: (p - 1) * l, take: l };
}
