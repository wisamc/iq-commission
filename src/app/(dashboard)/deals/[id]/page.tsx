import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import Link from 'next/link';
import StatusBadge from '@/components/ui/StatusBadge';
import DealDetailClient from './DealDetailClient';

interface Deal {
  id: string;
  title: string;
  client: string;
  repName: string;
  repId: string;
  status: string;
  contractValue: number;
  passThrough: number;
  taxes: number;
  cogs: number;
  bidGmPct: number;
  ncv: number;
  currency: string;
  closeDate: string;
  paymentSchedule: string;
  notes: string;
  description: string;
  createdAt: string;
  collections: Collection[];
  commissionSnapshot: CommissionSnapshot;
  adjustments: Adjustment[];
  activityLog: ActivityEntry[];
}

interface Collection {
  id: string;
  date: string;
  amount: number;
  reference: string;
  notes: string;
  recordedBy: string;
}

interface CommissionSnapshot {
  baseCommission: number;
  multiplier: number;
  totalCommission: number;
  upfront: number;
  postCollection: number;
  paidToDate: number;
  pendingAmount: number;
}

interface Adjustment {
  id: string;
  type: string;
  amount: number;
  reason: string;
  status: string;
  createdBy: string;
  createdAt: string;
}

interface ActivityEntry {
  id: string;
  action: string;
  performedBy: string;
  timestamp: string;
  notes: string;
}

async function getDeal(id: string): Promise<Deal | null> {
  try {
    const res = await fetch(`${process.env.NEXTAUTH_URL}/api/deals/${id}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
  } catch {
    // Demo data
    return {
      id,
      title: 'Network Upgrade — ACME Corp',
      client: 'ACME Corp',
      repName: 'Jane Smith',
      repId: 'r1',
      status: 'ACTIVE',
      contractValue: 480_000,
      passThrough: 80_000,
      taxes: 24_000,
      cogs: 120_000,
      bidGmPct: 34.5,
      ncv: 376_000,
      currency: 'USD',
      closeDate: '2026-01-15',
      paymentSchedule: 'MILESTONE',
      notes: 'Strategic account — priority delivery.',
      description: 'Full network infrastructure upgrade for ACME headquarters including core switching, wireless, and SD-WAN.',
      createdAt: '2026-01-10T09:00:00Z',
      collections: [
        { id: 'c1', date: '2026-01-20', amount: 150_000, reference: 'TXN-001', notes: 'First milestone', recordedBy: 'Finance Team' },
        { id: 'c2', date: '2026-02-05', amount: 96_200, reference: 'TXN-002', notes: 'Second milestone', recordedBy: 'Finance Team' },
      ],
      commissionSnapshot: {
        baseCommission: 37_600,
        multiplier: 1.25,
        totalCommission: 47_000,
        upfront: 14_100,
        postCollection: 32_900,
        paidToDate: 22_850,
        pendingAmount: 24_150,
      },
      adjustments: [
        { id: 'a1', type: 'DEDUCTION', amount: -2_500, reason: 'Revenue share adjustment', status: 'APPROVED', createdBy: 'Finance Admin', createdAt: '2026-02-10T10:00:00Z' },
      ],
      activityLog: [
        { id: 'al1', action: 'Deal created', performedBy: 'Jane Smith', timestamp: '2026-01-10T09:00:00Z', notes: '' },
        { id: 'al2', action: 'Submitted for approval', performedBy: 'Jane Smith', timestamp: '2026-01-12T11:30:00Z', notes: '' },
        { id: 'al3', action: 'Approved by Finance', performedBy: 'Finance Admin', timestamp: '2026-01-15T14:00:00Z', notes: 'All financials verified' },
        { id: 'al4', action: 'Collection recorded', performedBy: 'Finance Team', timestamp: '2026-01-20T10:00:00Z', notes: 'TXN-001' },
        { id: 'al5', action: 'Collection recorded', performedBy: 'Finance Team', timestamp: '2026-02-05T10:00:00Z', notes: 'TXN-002' },
      ],
    };
  }
}

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function DealDetailPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  const user = session?.user as { id: string; name: string; role: string };
  const deal = await getDeal(id);

  if (!deal) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-500">Deal not found.</p>
        <Link href="/deals" className="text-blue-600 hover:underline text-sm mt-2 inline-block">Back to deals</Link>
      </div>
    );
  }

  return <DealDetailClient deal={deal} user={user} />;
}
