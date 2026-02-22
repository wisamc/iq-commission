'use client';

import { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';

interface Collection {
  id: string;
  date: string;
  dealTitle: string;
  client: string;
  repName: string;
  amount: number;
  reference: string;
  dealId: string;
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(n);
}

const DEMO: Collection[] = [
  { id: 'c1', date: '2026-02-20', dealTitle: 'Network Upgrade — ACME Corp', client: 'ACME Corp', repName: 'Jane Smith', amount: 150_000, reference: 'TXN-2402-001', dealId: 'd1' },
  { id: 'c2', date: '2026-02-18', dealTitle: 'Cloud Migration — Beta Ltd', client: 'Beta Ltd', repName: 'John Doe', amount: 85_000, reference: 'TXN-2402-002', dealId: 'd2' },
  { id: 'c3', date: '2026-02-15', dealTitle: 'Security Suite — Gamma Inc', client: 'Gamma Inc', repName: 'Jane Smith', amount: 42_500, reference: 'TXN-2402-003', dealId: 'd3' },
  { id: 'c4', date: '2026-02-10', dealTitle: 'DC Refresh — Delta Co', client: 'Delta Co', repName: 'Sarah Lee', amount: 200_000, reference: 'TXN-2402-004', dealId: 'd4' },
  { id: 'c5', date: '2026-02-01', dealTitle: 'WAN Project — Echo Ltd', client: 'Echo Ltd', repName: 'Mark Chen', amount: 67_800, reference: 'TXN-2402-005', dealId: 'd5' },
];

export default function CollectionsPage() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [loading, setLoading] = useState(true);

  // Add collection form state
  const [addForm, setAddForm] = useState({ dealId: '', date: '', amount: '', reference: '', notes: '' });
  const [addError, setAddError] = useState('');
  const [addSubmitting, setAddSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/collections')
      .then((r) => r.json())
      .then((data) => setCollections(data.collections ?? DEMO))
      .catch(() => setCollections(DEMO))
      .finally(() => setLoading(false));
  }, []);

  const filtered = collections.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      c.dealTitle.toLowerCase().includes(q) ||
      c.client.toLowerCase().includes(q) ||
      c.repName.toLowerCase().includes(q) ||
      c.reference.toLowerCase().includes(q)
    );
  });

  const totalAmount = filtered.reduce((s, c) => s + c.amount, 0);

  async function handleAddCollection(e: React.FormEvent) {
    e.preventDefault();
    setAddError('');
    setAddSubmitting(true);
    try {
      const res = await fetch('/api/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(addForm),
      });
      if (!res.ok) throw new Error('Failed to add');
      const newCollection = await res.json();
      setCollections((prev) => [newCollection, ...prev]);
      setShowAddModal(false);
      setAddForm({ dealId: '', date: '', amount: '', reference: '', notes: '' });
    } catch {
      setAddError('Failed to add collection. Please try again.');
    } finally {
      setAddSubmitting(false);
    }
  }

  const inputClass = 'border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full';
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Collections</h1>
          <p className="text-sm text-gray-500 mt-1">{filtered.length} records &middot; {fmt(totalAmount)} total</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowImportModal(true)}
            className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors"
          >
            Import CSV
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium transition-colors"
          >
            + Add Collection
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex gap-3 flex-wrap items-end">
          <div className="flex-1 min-w-48">
            <label className="block text-xs font-medium text-gray-500 mb-1">Search</label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Deal, client, rep, or reference..."
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Date', 'Deal', 'Client', 'Rep', 'Amount', 'Reference'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-400">Loading...</td></tr>
              ) : filtered.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm text-gray-900">{new Date(c.date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                  <td className="px-4 py-3 text-sm font-medium text-blue-600 hover:underline cursor-pointer">{c.dealTitle}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{c.client}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{c.repName}</td>
                  <td className="px-4 py-3 text-sm font-semibold text-green-700">{fmt(c.amount)}</td>
                  <td className="px-4 py-3 text-sm font-mono text-gray-600">{c.reference}</td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-400">No collections found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Collection Modal */}
      <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title="Add Collection" size="md">
        <form onSubmit={handleAddCollection} className="space-y-4">
          {addError && <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-sm text-red-700">{addError}</div>}
          <div>
            <label className={labelClass}>Deal ID / Reference <span className="text-red-500">*</span></label>
            <input required type="text" value={addForm.dealId} onChange={(e) => setAddForm({ ...addForm, dealId: e.target.value })} className={inputClass} placeholder="Deal ID or title" />
          </div>
          <div>
            <label className={labelClass}>Collection Date <span className="text-red-500">*</span></label>
            <input required type="date" value={addForm.date} onChange={(e) => setAddForm({ ...addForm, date: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Amount (USD) <span className="text-red-500">*</span></label>
            <input required type="number" min="0" step="0.01" value={addForm.amount} onChange={(e) => setAddForm({ ...addForm, amount: e.target.value })} className={inputClass} placeholder="0.00" />
          </div>
          <div>
            <label className={labelClass}>Reference Number</label>
            <input type="text" value={addForm.reference} onChange={(e) => setAddForm({ ...addForm, reference: e.target.value })} className={inputClass} placeholder="TXN-..." />
          </div>
          <div>
            <label className={labelClass}>Notes</label>
            <textarea rows={2} value={addForm.notes} onChange={(e) => setAddForm({ ...addForm, notes: e.target.value })} className={inputClass} placeholder="Optional notes" />
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" onClick={() => setShowAddModal(false)} className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors">Cancel</button>
            <button type="submit" disabled={addSubmitting} className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors">
              {addSubmitting ? 'Adding...' : 'Add Collection'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Import Modal */}
      <Modal isOpen={showImportModal} onClose={() => setShowImportModal(false)} title="Import Collections from CSV" size="md">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">Upload a CSV file with columns: <code className="bg-gray-100 px-1 rounded text-xs">deal_id, date, amount, reference, notes</code></p>
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
            <p className="text-sm text-gray-400 mb-2">Drag and drop your CSV file here</p>
            <label className="cursor-pointer inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 transition-colors">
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
