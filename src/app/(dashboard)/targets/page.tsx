'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import Modal from '@/components/ui/Modal';

interface Target {
  id: string;
  repId: string;
  repName: string;
  year: number;
  quarter: number | null;
  type: 'QUARTERLY' | 'ANNUAL';
  amount: number;
}

const CAN_EDIT_ROLES = ['ADMIN', 'FINANCE', 'SALES_OPS'];

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(n);
}

const DEMO_TARGETS: Target[] = [
  { id: 't1', repId: 'r1', repName: 'Jane Smith', year: 2026, quarter: 1, type: 'QUARTERLY', amount: 500_000 },
  { id: 't2', repId: 'r1', repName: 'Jane Smith', year: 2026, quarter: null, type: 'ANNUAL', amount: 2_000_000 },
  { id: 't3', repId: 'r2', repName: 'John Doe', year: 2026, quarter: 1, type: 'QUARTERLY', amount: 400_000 },
  { id: 't4', repId: 'r2', repName: 'John Doe', year: 2026, quarter: null, type: 'ANNUAL', amount: 1_600_000 },
  { id: 't5', repId: 'r3', repName: 'Sarah Lee', year: 2026, quarter: 1, type: 'QUARTERLY', amount: 450_000 },
  { id: 't6', repId: 'r4', repName: 'Mark Chen', year: 2026, quarter: 1, type: 'QUARTERLY', amount: 350_000 },
];

export default function TargetsPage() {
  const { data: session } = useSession();
  const user = session?.user as { role: string } | undefined;
  const canEdit = user ? CAN_EDIT_ROLES.includes(user.role) : false;

  const [targets, setTargets] = useState<Target[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [editTarget, setEditTarget] = useState<Target | null>(null);
  const [formError, setFormError] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);

  const [form, setForm] = useState({
    repId: '',
    year: new Date().getFullYear(),
    type: 'QUARTERLY' as 'QUARTERLY' | 'ANNUAL',
    quarter: 1,
    amount: '',
  });

  const [reps, setReps] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    Promise.all([
      fetch('/api/targets').then((r) => r.json()).catch(() => ({ targets: DEMO_TARGETS })),
      fetch('/api/users?role=REP').then((r) => r.json()).catch(() => ({ users: [{ id: 'r1', name: 'Jane Smith' }, { id: 'r2', name: 'John Doe' }, { id: 'r3', name: 'Sarah Lee' }] })),
    ]).then(([targetsData, usersData]) => {
      setTargets(targetsData.targets ?? DEMO_TARGETS);
      setReps(usersData.users ?? []);
    }).finally(() => setLoading(false));
  }, []);

  function openEdit(t: Target) {
    setEditTarget(t);
    setForm({ repId: t.repId, year: t.year, type: t.type, quarter: t.quarter ?? 1, amount: String(t.amount) });
    setShowAddModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormSubmitting(true);
    try {
      const body = { ...form, amount: parseFloat(form.amount), quarter: form.type === 'QUARTERLY' ? form.quarter : null };
      const url = editTarget ? `/api/targets/${editTarget.id}` : '/api/targets';
      const method = editTarget ? 'PATCH' : 'POST';
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error('Failed');
      const saved = await res.json();
      if (editTarget) {
        setTargets((prev) => prev.map((t) => (t.id === editTarget.id ? saved : t)));
      } else {
        setTargets((prev) => [...prev, saved]);
      }
      setShowAddModal(false);
      setEditTarget(null);
      setForm({ repId: '', year: new Date().getFullYear(), type: 'QUARTERLY', quarter: 1, amount: '' });
    } catch {
      setFormError('Failed to save target. Please try again.');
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
          <h1 className="text-2xl font-bold text-gray-900">Targets</h1>
          <p className="text-sm text-gray-500 mt-1">Sales rep quota and target management</p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <button
              onClick={() => setShowImportModal(true)}
              className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors"
            >
              Import CSV
            </button>
            <button
              onClick={() => { setEditTarget(null); setForm({ repId: '', year: new Date().getFullYear(), type: 'QUARTERLY', quarter: 1, amount: '' }); setShowAddModal(true); }}
              className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium transition-colors"
            >
              + Add Target
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Rep', 'Type', 'Year', 'Quarter', 'Target Amount', ...(canEdit ? ['Actions'] : [])].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={canEdit ? 6 : 5} className="px-4 py-10 text-center text-sm text-gray-400">Loading...</td></tr>
              ) : targets.map((t) => (
                <tr key={t.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{t.repName}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${t.type === 'ANNUAL' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                      {t.type === 'ANNUAL' ? 'Annual' : 'Quarterly'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700">{t.year}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{t.quarter ? `Q${t.quarter}` : '—'}</td>
                  <td className="px-4 py-3 text-sm font-semibold text-gray-900">{fmt(t.amount)}</td>
                  {canEdit && (
                    <td className="px-4 py-3 text-sm">
                      <button onClick={() => openEdit(t)} className="text-blue-600 hover:text-blue-800 text-xs font-medium">Edit</button>
                    </td>
                  )}
                </tr>
              ))}
              {!loading && targets.length === 0 && (
                <tr><td colSpan={canEdit ? 6 : 5} className="px-4 py-10 text-center text-sm text-gray-400">No targets set.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal isOpen={showAddModal} onClose={() => { setShowAddModal(false); setEditTarget(null); }} title={editTarget ? 'Edit Target' : 'Add Target'} size="md">
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-sm text-red-700">{formError}</div>}
          <div>
            <label className={labelClass}>Rep <span className="text-red-500">*</span></label>
            <select required value={form.repId} onChange={(e) => setForm({ ...form, repId: e.target.value })} className={`${inputClass} bg-white`}>
              <option value="">Select a rep...</option>
              {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Year <span className="text-red-500">*</span></label>
              <input required type="number" min="2020" max="2050" value={form.year} onChange={(e) => setForm({ ...form, year: parseInt(e.target.value) })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Type <span className="text-red-500">*</span></label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as 'QUARTERLY' | 'ANNUAL' })} className={`${inputClass} bg-white`}>
                <option value="QUARTERLY">Quarterly</option>
                <option value="ANNUAL">Annual</option>
              </select>
            </div>
          </div>
          {form.type === 'QUARTERLY' && (
            <div>
              <label className={labelClass}>Quarter</label>
              <select value={form.quarter} onChange={(e) => setForm({ ...form, quarter: parseInt(e.target.value) })} className={`${inputClass} bg-white`}>
                <option value="1">Q1</option>
                <option value="2">Q2</option>
                <option value="3">Q3</option>
                <option value="4">Q4</option>
              </select>
            </div>
          )}
          <div>
            <label className={labelClass}>Target Amount (USD) <span className="text-red-500">*</span></label>
            <input required type="number" min="0" step="1000" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={inputClass} placeholder="0" />
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" onClick={() => { setShowAddModal(false); setEditTarget(null); }} className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors">Cancel</button>
            <button type="submit" disabled={formSubmitting} className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors">
              {formSubmitting ? 'Saving...' : editTarget ? 'Update Target' : 'Add Target'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Import Modal */}
      <Modal isOpen={showImportModal} onClose={() => setShowImportModal(false)} title="Import Targets from CSV" size="md">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">Upload a CSV with columns: <code className="bg-gray-100 px-1 rounded text-xs">rep_email, year, type, quarter, amount</code></p>
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
            <p className="text-sm text-gray-400 mb-2">Drag and drop your CSV file here</p>
            <label className="cursor-pointer inline-flex bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 transition-colors">
              Choose File
              <input type="file" accept=".csv" className="sr-only" onChange={() => {}} />
            </label>
          </div>
          <div className="flex gap-3 justify-end">
            <button onClick={() => setShowImportModal(false)} className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors">Close</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
