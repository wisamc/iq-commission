'use client';

import { useState } from 'react';
import Link from 'next/link';
import StatusBadge from '@/components/ui/StatusBadge';
import { useRouter } from 'next/navigation';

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

type Tab = 'overview' | 'collections' | 'commission' | 'adjustments' | 'activity';

interface Props {
  deal: Deal;
  user: { id: string; name: string; role: string };
}

function fmt(n: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 0 }).format(n);
}

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function DealDetailClient({ deal, user }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [actionLoading, setActionLoading] = useState('');
  const [actionError, setActionError] = useState('');
  const router = useRouter();

  const totalCollected = deal.collections.reduce((s, c) => s + c.amount, 0);
  const collectionPct = deal.contractValue > 0 ? (totalCollected / deal.contractValue) * 100 : 0;

  async function performAction(action: string) {
    setActionLoading(action);
    setActionError('');
    try {
      const res = await fetch(`/api/deals/${deal.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error('Action failed');
      router.refresh();
    } catch {
      setActionError('Could not complete this action. Please try again.');
    } finally {
      setActionLoading('');
    }
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'collections', label: `Collections (${deal.collections.length})` },
    { key: 'commission', label: 'Commission' },
    { key: 'adjustments', label: `Adjustments (${deal.adjustments.length})` },
    { key: 'activity', label: 'Activity Log' },
  ];

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <Link href="/deals" className="mt-1 text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-gray-900">{deal.title}</h1>
              <StatusBadge status={deal.status} size="md" />
            </div>
            <p className="text-sm text-gray-500 mt-1">{deal.client} &middot; Rep: {deal.repName}</p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-shrink-0 flex-wrap justify-end">
          {deal.status === 'DRAFT' && (
            <button
              onClick={() => performAction('SUBMIT_FOR_APPROVAL')}
              disabled={!!actionLoading}
              className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors"
            >
              {actionLoading === 'SUBMIT_FOR_APPROVAL' ? 'Submitting...' : 'Submit for Approval'}
            </button>
          )}
          {deal.status === 'PENDING_APPROVAL' && ['ADMIN', 'FINANCE'].includes(user.role) && (
            <>
              <button
                onClick={() => performAction('APPROVE')}
                disabled={!!actionLoading}
                className="bg-green-600 text-white hover:bg-green-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors"
              >
                {actionLoading === 'APPROVE' ? 'Approving...' : 'Approve'}
              </button>
              <button
                onClick={() => performAction('REJECT')}
                disabled={!!actionLoading}
                className="bg-red-600 text-white hover:bg-red-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors"
              >
                Reject
              </button>
            </>
          )}
          {deal.status === 'ACTIVE' && (
            <>
              <button
                onClick={() => performAction('RECORD_COLLECTION')}
                disabled={!!actionLoading}
                className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors"
              >
                Record Collection
              </button>
              {['ADMIN', 'FINANCE', 'SALES_OPS', 'SALES_MANAGER'].includes(user.role) && (
                <>
                  <button
                    onClick={() => performAction('CLOSE_OUT')}
                    disabled={!!actionLoading}
                    className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors"
                  >
                    Close Out
                  </button>
                  <button
                    onClick={() => performAction('CANCEL')}
                    disabled={!!actionLoading}
                    className="bg-red-600 text-white hover:bg-red-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors"
                  >
                    Cancel
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {actionError && (
        <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3">
          <p className="text-sm text-red-700">{actionError}</p>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.key
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Deal Details */}
          <div className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h2 className="text-base font-semibold text-gray-900 mb-4">Deal Details</h2>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              {[
                ['Client', deal.client],
                ['Rep', deal.repName],
                ['Close Date', deal.closeDate ? fmtDate(deal.closeDate) : '—'],
                ['Payment Schedule', deal.paymentSchedule.replace('_', ' ')],
                ['Currency', deal.currency],
                ['Created', fmtDate(deal.createdAt)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-gray-500 font-medium">{label}</dt>
                  <dd className="text-gray-900 mt-0.5">{value}</dd>
                </div>
              ))}
              {deal.description && (
                <div className="col-span-2">
                  <dt className="text-gray-500 font-medium">Description</dt>
                  <dd className="text-gray-900 mt-0.5">{deal.description}</dd>
                </div>
              )}
              {deal.notes && (
                <div className="col-span-2">
                  <dt className="text-gray-500 font-medium">Notes</dt>
                  <dd className="text-gray-900 mt-0.5">{deal.notes}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* Financial Summary */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h2 className="text-base font-semibold text-gray-900 mb-4">Financial Summary</h2>
            <div className="space-y-3 text-sm">
              {[
                ['Contract Value', fmt(deal.contractValue, deal.currency), false],
                ['Pass-Through Costs', `(${fmt(deal.passThrough, deal.currency)})`, false],
                ['Taxes', `(${fmt(deal.taxes, deal.currency)})`, false],
                ['NCV', fmt(deal.ncv, deal.currency), true],
                ['Bid GM%', `${deal.bidGmPct.toFixed(1)}%`, false],
                ['Commission Earned', fmt(deal.commissionSnapshot.totalCommission), false],
              ].map(([label, value, highlight]) => (
                <div key={label as string} className={`flex justify-between ${highlight ? 'pt-2 border-t border-gray-200 font-semibold' : ''}`}>
                  <span className={highlight ? 'text-gray-900' : 'text-gray-500'}>{label}</span>
                  <span className={highlight ? 'text-blue-700' : 'text-gray-900'}>{value}</span>
                </div>
              ))}
            </div>

            {/* Collection progress */}
            <div className="mt-4 pt-4 border-t border-gray-100">
              <div className="flex justify-between text-xs text-gray-500 mb-1">
                <span>Collection Progress</span>
                <span>{collectionPct.toFixed(0)}%</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-2.5">
                <div
                  className="bg-green-500 h-2.5 rounded-full"
                  style={{ width: `${Math.min(collectionPct, 100)}%` }}
                />
              </div>
              <p className="text-xs text-gray-400 mt-1">
                {fmt(totalCollected)} of {fmt(deal.contractValue)} collected
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'collections' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-5 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Collections</h2>
              <p className="text-sm text-gray-500 mt-0.5">
                Total collected: {fmt(totalCollected)} ({collectionPct.toFixed(1)}%)
              </p>
            </div>
            {deal.status === 'ACTIVE' && (
              <button
                onClick={() => performAction('RECORD_COLLECTION')}
                className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium transition-colors"
              >
                + Record Collection
              </button>
            )}
          </div>
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Date', 'Amount', 'Reference', 'Notes', 'Recorded By'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {deal.collections.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm text-gray-900">{fmtDate(c.date)}</td>
                  <td className="px-4 py-3 text-sm font-semibold text-green-700">{fmt(c.amount)}</td>
                  <td className="px-4 py-3 text-sm text-gray-600 font-mono">{c.reference}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{c.notes || '—'}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{c.recordedBy}</td>
                </tr>
              ))}
              {deal.collections.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-400">No collections recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'commission' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-5">Commission Breakdown</h2>
          <div className="max-w-md space-y-3 text-sm">
            {[
              ['Base Commission', fmt(deal.commissionSnapshot.baseCommission)],
              ['Attainment Multiplier', `${deal.commissionSnapshot.multiplier.toFixed(2)}x`],
              ['Total Commission', fmt(deal.commissionSnapshot.totalCommission)],
              ['Upfront (30%)', fmt(deal.commissionSnapshot.upfront)],
              ['Post-Collection (70%)', fmt(deal.commissionSnapshot.postCollection)],
              ['Paid to Date', fmt(deal.commissionSnapshot.paidToDate)],
              ['Pending Amount', fmt(deal.commissionSnapshot.pendingAmount)],
            ].map(([label, value], i) => (
              <div key={label as string} className={`flex justify-between py-2 ${i === 2 ? 'border-t border-b border-gray-200 font-semibold' : 'border-b border-gray-50'}`}>
                <span className="text-gray-600">{label}</span>
                <span className={`${i === 2 ? 'text-blue-700 font-bold' : 'text-gray-900 font-medium'}`}>{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'adjustments' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-5 border-b border-gray-200">
            <h2 className="text-base font-semibold text-gray-900">Adjustments</h2>
          </div>
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Type', 'Amount', 'Reason', 'Status', 'Created By', 'Date'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {deal.adjustments.map((a) => (
                <tr key={a.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{a.type}</td>
                  <td className={`px-4 py-3 text-sm font-semibold ${a.amount < 0 ? 'text-red-600' : 'text-green-700'}`}>{fmt(a.amount)}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{a.reason}</td>
                  <td className="px-4 py-3 text-sm"><StatusBadge status={a.status} /></td>
                  <td className="px-4 py-3 text-sm text-gray-600">{a.createdBy}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{fmtDate(a.createdAt)}</td>
                </tr>
              ))}
              {deal.adjustments.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-400">No adjustments for this deal.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'activity' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-5">Activity Log</h2>
          <div className="space-y-4">
            {deal.activityLog.map((entry, i) => (
              <div key={entry.id} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                    <span className="text-xs font-bold text-blue-600">{i + 1}</span>
                  </div>
                  {i < deal.activityLog.length - 1 && <div className="w-px flex-1 bg-gray-200 mt-1" />}
                </div>
                <div className="pb-4 flex-1">
                  <p className="text-sm font-medium text-gray-900">{entry.action}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {entry.performedBy} &middot; {fmtDate(entry.timestamp)}
                  </p>
                  {entry.notes && <p className="text-xs text-gray-400 mt-1">{entry.notes}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
