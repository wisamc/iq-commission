'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import StatusBadge from '@/components/ui/StatusBadge';

interface LineItem {
  id: string;
  repId: string;
  repName: string;
  type: 'UPFRONT' | 'POST_COLLECTION' | 'BONUS' | 'ADJUSTMENT';
  dealId: string | null;
  dealTitle: string | null;
  amount: number;
  description: string;
}

interface PayoutRun {
  id: string;
  period: string;
  status: string;
  totalAmount: number;
  generatedBy: string;
  approvedBy: string | null;
  createdAt: string;
  lineItems: LineItem[];
}

const DEMO_RUN: PayoutRun = {
  id: 'pr1',
  period: 'Q1 2026',
  status: 'APPROVED',
  totalAmount: 142_800,
  generatedBy: 'Finance Admin',
  approvedBy: 'CFO',
  createdAt: '2026-02-15T10:00:00Z',
  lineItems: [
    { id: 'li1', repId: 'r1', repName: 'Jane Smith', type: 'UPFRONT', dealId: 'd1', dealTitle: 'Network Upgrade — ACME Corp', amount: 14_100, description: '30% upfront on activation' },
    { id: 'li2', repId: 'r1', repName: 'Jane Smith', type: 'POST_COLLECTION', dealId: 'd1', dealTitle: 'Network Upgrade — ACME Corp', amount: 21_390, description: '70% post-collection (65% collected)' },
    { id: 'li3', repId: 'r1', repName: 'Jane Smith', type: 'POST_COLLECTION', dealId: 'd3', dealTitle: 'Security Suite — Gamma Inc', amount: 9_360, description: '70% post-collection (100% collected)' },
    { id: 'li4', repId: 'r2', repName: 'John Doe', type: 'UPFRONT', dealId: 'd4', dealTitle: 'DC Refresh — Delta Co', amount: 9_000, description: '30% upfront on activation' },
    { id: 'li5', repId: 'r2', repName: 'John Doe', type: 'BONUS', dealId: null, dealTitle: null, amount: 5_000, description: 'Q3 2025 annual bonus' },
    { id: 'li6', repId: 'r3', repName: 'Sarah Lee', type: 'POST_COLLECTION', dealId: 'd5', dealTitle: 'WAN Project — Echo Ltd', amount: 10_400, description: '70% post-collection (100% collected)' },
    { id: 'li7', repId: 'r3', repName: 'Sarah Lee', type: 'ADJUSTMENT', dealId: null, dealTitle: null, amount: -2_500, description: 'Revenue share deduction' },
    { id: 'li8', repId: 'r4', repName: 'Mark Chen', type: 'UPFRONT', dealId: 'd6', dealTitle: 'ERP Rollout — Zeta Corp', amount: 6_750, description: '30% upfront on activation' },
  ],
};

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(n);
}

const TYPE_LABELS: Record<string, string> = {
  UPFRONT: 'Upfront',
  POST_COLLECTION: 'Post-Collection',
  BONUS: 'Bonus',
  ADJUSTMENT: 'Adjustment',
};

const TYPE_COLORS: Record<string, string> = {
  UPFRONT: 'bg-blue-100 text-blue-700',
  POST_COLLECTION: 'bg-green-100 text-green-700',
  BONUS: 'bg-purple-100 text-purple-700',
  ADJUSTMENT: 'bg-red-100 text-red-700',
};

export default function PayoutRunDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user as { role: string } | undefined;

  const [run, setRun] = useState<PayoutRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState('');
  const [actionError, setActionError] = useState('');

  const canManage = user ? ['ADMIN', 'FINANCE'].includes(user.role) : false;

  useEffect(() => {
    fetch(`/api/payout-runs/${params.id}`)
      .then((r) => r.json())
      .then((data) => setRun(data))
      .catch(() => setRun(DEMO_RUN))
      .finally(() => setLoading(false));
  }, [params.id]);

  async function performAction(action: string) {
    if (!run) return;
    setActionLoading(action);
    setActionError('');
    try {
      const res = await fetch(`/api/payout-runs/${run.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error();
      const updated = await res.json();
      setRun(updated);
    } catch {
      setActionError('Action failed. Please try again.');
    } finally {
      setActionLoading('');
    }
  }

  function exportCSV() {
    if (!run) return;
    const rows = [
      ['Rep', 'Type', 'Deal', 'Description', 'Amount'],
      ...run.lineItems.map((li) => [
        li.repName, TYPE_LABELS[li.type], li.dealTitle ?? '', li.description, String(li.amount)
      ])
    ];
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payout-run-${run.period.replace(' ', '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <div className="text-center py-20 text-gray-400 text-sm">Loading...</div>;
  if (!run) return <div className="text-center py-20"><p className="text-gray-500">Payout run not found.</p><Link href="/payout-runs" className="text-blue-600 text-sm hover:underline mt-2 inline-block">Back</Link></div>;

  // Group by rep
  const byRep = run.lineItems.reduce<Record<string, LineItem[]>>((acc, li) => {
    if (!acc[li.repId]) acc[li.repId] = [];
    acc[li.repId].push(li);
    return acc;
  }, {});

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <Link href="/payout-runs" className="mt-1 text-gray-400 hover:text-gray-600 transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-900">Payout Run — {run.period}</h1>
              <StatusBadge status={run.status} size="md" />
            </div>
            <p className="text-sm text-gray-500 mt-1">
              Total: <span className="font-semibold text-gray-900">{fmt(run.totalAmount)}</span>
              &nbsp;&middot;&nbsp;Generated by {run.generatedBy}
              {run.approvedBy && <>&nbsp;&middot;&nbsp;Approved by {run.approvedBy}</>}
            </p>
          </div>
        </div>

        {/* Actions */}
        {canManage && (
          <div className="flex gap-2 flex-shrink-0 flex-wrap justify-end">
            {run.status === 'DRAFT' && (
              <button onClick={() => performAction('GENERATE')} disabled={!!actionLoading} className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors">
                {actionLoading === 'GENERATE' ? 'Generating...' : 'Generate'}
              </button>
            )}
            {run.status === 'DRAFT' && (
              <button onClick={() => performAction('SUBMIT')} disabled={!!actionLoading} className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors">
                Submit for Approval
              </button>
            )}
            {run.status === 'PENDING_APPROVAL' && (
              <button onClick={() => performAction('APPROVE')} disabled={!!actionLoading} className="bg-green-600 text-white hover:bg-green-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors">
                {actionLoading === 'APPROVE' ? 'Approving...' : 'Approve'}
              </button>
            )}
            {run.status === 'APPROVED' && (
              <button onClick={() => performAction('LOCK')} disabled={!!actionLoading} className="bg-blue-700 text-white hover:bg-blue-800 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors">
                Lock
              </button>
            )}
            <button onClick={exportCSV} className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors">
              Export CSV
            </button>
          </div>
        )}
      </div>

      {actionError && <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3"><p className="text-sm text-red-700">{actionError}</p></div>}

      {/* Line Items grouped by rep */}
      <div className="space-y-4">
        {Object.entries(byRep).map(([repId, items]) => {
          const repTotal = items.reduce((s, li) => s + li.amount, 0);
          const repName = items[0].repName;
          return (
            <div key={repId} className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="px-5 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900">{repName}</h3>
                <span className={`text-sm font-bold ${repTotal >= 0 ? 'text-gray-900' : 'text-red-600'}`}>{fmt(repTotal)}</span>
              </div>
              <table className="w-full divide-y divide-gray-100 text-sm">
                <thead>
                  <tr className="bg-gray-50">
                    {['Type', 'Deal', 'Description', 'Amount'].map((h) => (
                      <th key={h} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {items.map((li) => (
                    <tr key={li.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_COLORS[li.type]}`}>
                          {TYPE_LABELS[li.type]}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-gray-600">{li.dealTitle ?? '—'}</td>
                      <td className="px-4 py-2.5 text-gray-500">{li.description}</td>
                      <td className={`px-4 py-2.5 font-semibold ${li.amount < 0 ? 'text-red-600' : 'text-gray-900'}`}>{fmt(li.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>

      {/* Grand Total */}
      <div className="bg-blue-600 rounded-lg p-4 flex items-center justify-between text-white">
        <span className="font-semibold">Grand Total</span>
        <span className="text-xl font-bold">{fmt(run.totalAmount)}</span>
      </div>
    </div>
  );
}
