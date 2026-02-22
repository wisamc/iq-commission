'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import Modal from '@/components/ui/Modal';
import StatusBadge from '@/components/ui/StatusBadge';

interface Adjustment {
  id: string;
  type: string;
  dealId: string | null;
  dealTitle: string | null;
  repId: string;
  repName: string;
  amount: number;
  reason: string;
  status: string;
  createdBy: string;
  createdAt: string;
}

const DEMO: Adjustment[] = [
  { id: 'a1', type: 'DEDUCTION', dealId: 'd1', dealTitle: 'Network Upgrade — ACME Corp', repId: 'r1', repName: 'Jane Smith', amount: -2500, reason: 'Revenue share adjustment Q4', status: 'APPROVED', createdBy: 'Finance Admin', createdAt: '2026-02-10T10:00:00Z' },
  { id: 'a2', type: 'BONUS', dealId: null, dealTitle: null, repId: 'r2', repName: 'John Doe', amount: 1500, reason: 'Customer satisfaction bonus', status: 'PENDING', createdBy: 'Sales Manager', createdAt: '2026-02-14T09:00:00Z' },
  { id: 'a3', type: 'CORRECTION', dealId: 'd3', dealTitle: 'Security Suite — Gamma Inc', repId: 'r1', repName: 'Jane Smith', amount: 800, reason: 'Commission rate correction', status: 'PENDING', createdBy: 'Finance Admin', createdAt: '2026-02-18T14:00:00Z' },
  { id: 'a4', type: 'DEDUCTION', dealId: 'd2', dealTitle: 'Cloud Migration — Beta Ltd', repId: 'r2', repName: 'John Doe', amount: -1200, reason: 'Deal cancellation partial clawback', status: 'REJECTED', createdBy: 'Finance Admin', createdAt: '2026-01-25T11:00:00Z' },
];

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(n);
}

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

const CAN_APPROVE_ROLES = ['ADMIN', 'FINANCE'];

export default function AdjustmentsPage() {
  const { data: session } = useSession();
  const user = session?.user as { role: string } | undefined;
  const canApprove = user ? CAN_APPROVE_ROLES.includes(user.role) : false;

  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState('');

  const [reps, setReps] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState({ type: 'BONUS', dealId: '', repId: '', amount: '', reason: '' });

  useEffect(() => {
    Promise.all([
      fetch('/api/adjustments').then((r) => r.json()).catch(() => ({ adjustments: DEMO })),
      fetch('/api/users?role=REP').then((r) => r.json()).catch(() => ({ users: [{ id: 'r1', name: 'Jane Smith' }, { id: 'r2', name: 'John Doe' }] })),
    ]).then(([adjData, usersData]) => {
      setAdjustments(adjData.adjustments ?? DEMO);
      setReps(usersData.users ?? []);
    }).finally(() => setLoading(false));
  }, []);

  async function handleApprove(id: string) {
    setActionLoading(id + '-approve');
    try {
      await fetch(`/api/adjustments/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'APPROVE' }) });
      setAdjustments((prev) => prev.map((a) => a.id === id ? { ...a, status: 'APPROVED' } : a));
    } catch { /* silent */ }
    setActionLoading('');
  }

  async function handleReject(id: string) {
    setActionLoading(id + '-reject');
    try {
      await fetch(`/api/adjustments/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'REJECT' }) });
      setAdjustments((prev) => prev.map((a) => a.id === id ? { ...a, status: 'REJECTED' } : a));
    } catch { /* silent */ }
    setActionLoading('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormSubmitting(true);
    try {
      const body = { ...form, amount: parseFloat(form.amount) };
      const res = await fetch('/api/adjustments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error('Failed');
      const saved = await res.json();
      setAdjustments((prev) => [saved, ...prev]);
      setShowNewModal(false);
      setForm({ type: 'BONUS', dealId: '', repId: '', amount: '', reason: '' });
    } catch {
      setFormError('Failed to create adjustment. Please try again.');
    } finally {
      setFormSubmitting(false);
    }
  }

  const inputClass = 'border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full';
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Adjustments</h1>
          <p className="text-sm text-gray-500 mt-1">Manual commission adjustments and corrections</p>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium transition-colors"
        >
          + New Adjustment
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Type', 'Deal', 'Rep', 'Amount', 'Reason', 'Status', 'Created By', 'Date', ...(canApprove ? ['Actions'] : [])].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={canApprove ? 9 : 8} className="px-4 py-10 text-center text-sm text-gray-400">Loading...</td></tr>
              ) : adjustments.map((a) => (
                <tr key={a.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{a.type}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{a.dealTitle ?? '—'}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{a.repName}</td>
                  <td className={`px-4 py-3 text-sm font-semibold ${a.amount < 0 ? 'text-red-600' : 'text-green-700'}`}>{fmt(a.amount)}</td>
                  <td className="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">{a.reason}</td>
                  <td className="px-4 py-3 text-sm"><StatusBadge status={a.status} /></td>
                  <td className="px-4 py-3 text-sm text-gray-500">{a.createdBy}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{fmtDate(a.createdAt)}</td>
                  {canApprove && (
                    <td className="px-4 py-3 text-sm">
                      {a.status === 'PENDING' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleApprove(a.id)}
                            disabled={actionLoading === a.id + '-approve'}
                            className="text-xs bg-green-100 text-green-700 hover:bg-green-200 px-2 py-1 rounded font-medium disabled:opacity-50 transition-colors"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleReject(a.id)}
                            disabled={actionLoading === a.id + '-reject'}
                            className="text-xs bg-red-100 text-red-700 hover:bg-red-200 px-2 py-1 rounded font-medium disabled:opacity-50 transition-colors"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {!loading && adjustments.length === 0 && (
                <tr><td colSpan={canApprove ? 9 : 8} className="px-4 py-10 text-center text-sm text-gray-400">No adjustments found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Adjustment Modal */}
      <Modal isOpen={showNewModal} onClose={() => setShowNewModal(false)} title="New Adjustment" size="md">
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-sm text-red-700">{formError}</div>}
          <div>
            <label className={labelClass}>Type <span className="text-red-500">*</span></label>
            <select required value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={`${inputClass} bg-white`}>
              <option value="BONUS">Bonus</option>
              <option value="DEDUCTION">Deduction</option>
              <option value="CORRECTION">Correction</option>
              <option value="CLAWBACK">Clawback</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Rep <span className="text-red-500">*</span></label>
            <select required value={form.repId} onChange={(e) => setForm({ ...form, repId: e.target.value })} className={`${inputClass} bg-white`}>
              <option value="">Select a rep...</option>
              {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Deal ID (optional)</label>
            <input type="text" value={form.dealId} onChange={(e) => setForm({ ...form, dealId: e.target.value })} className={inputClass} placeholder="Leave blank for non-deal adjustments" />
          </div>
          <div>
            <label className={labelClass}>Amount (USD) <span className="text-red-500">*</span></label>
            <input required type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={inputClass} placeholder="Use negative for deductions, e.g. -500" />
          </div>
          <div>
            <label className={labelClass}>Reason <span className="text-red-500">*</span></label>
            <textarea required rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={inputClass} placeholder="Describe the reason for this adjustment..." />
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" onClick={() => setShowNewModal(false)} className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors">Cancel</button>
            <button type="submit" disabled={formSubmitting} className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors">
              {formSubmitting ? 'Creating...' : 'Create Adjustment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
