'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import CommissionCalculator from '@/components/deals/CommissionCalculator';
import PassThroughForm, { getDefaultPassThroughItems } from '@/components/deals/PassThroughForm';

interface User {
  id: string;
  name: string;
  role: string;
}

interface PassThroughItem {
  key: string;
  label: string;
  description: string;
  amount: number;
}

export default function NewDealPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [reps, setReps] = useState<User[]>([]);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [account, setAccount] = useState('');
  const [repId, setRepId] = useState('');
  const [contractValue, setContractValue] = useState(0);
  const [taxes, setTaxes] = useState(0);
  const [cogs, setCogs] = useState(0);
  const [bidGmPct, setBidGmPct] = useState(0);
  const [currency, setCurrency] = useState('USD');
  const [closeDate, setCloseDate] = useState('');
  const [paymentSchedule, setPaymentSchedule] = useState<'PRO_RATA' | 'MILESTONE'>('PRO_RATA');
  const [notes, setNotes] = useState('');
  const [passThroughItems, setPassThroughItems] = useState<PassThroughItem[]>(getDefaultPassThroughItems());

  const totalPassThrough = passThroughItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);

  useEffect(() => {
    fetch('/api/users?role=REP')
      .then((r) => r.json())
      .then((data) => setReps(data.users ?? []))
      .catch(() => {
        setReps([
          { id: 'r1', name: 'Jane Smith', role: 'REP' },
          { id: 'r2', name: 'John Doe', role: 'REP' },
          { id: 'r3', name: 'Sarah Lee', role: 'REP' },
        ]);
      });
  }, []);

  // Auto-compute GM% when contract value and costs change
  useEffect(() => {
    const ncv = contractValue - totalPassThrough - taxes;
    const gm = ncv > 0 && contractValue > 0 ? ((ncv - cogs) / ncv) * 100 : 0;
    setBidGmPct(Math.max(0, parseFloat(gm.toFixed(2))));
  }, [contractValue, totalPassThrough, taxes, cogs]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const body = {
        title,
        description,
        account,
        repId,
        contractValue,
        passThrough: totalPassThrough,
        passThroughBreakdown: passThroughItems,
        taxes,
        cogs,
        bidGmPct,
        currency,
        closeDate,
        paymentSchedule,
        notes,
      };

      const res = await fetch('/api/deals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message ?? 'Failed to create deal');
      }

      const deal = await res.json();
      router.push(`/deals/${deal.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass = 'border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full';
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => router.back()}
          className="text-gray-400 hover:text-gray-600 transition-colors"
          aria-label="Go back"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">New Deal</h1>
          <p className="text-sm text-gray-500">Fill in the deal details below.</p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Deal Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className={labelClass}>Deal Title <span className="text-red-500">*</span></label>
              <input required type="text" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} placeholder="e.g. Network Upgrade — ACME Corp" />
            </div>
            <div>
              <label className={labelClass}>Account / Client <span className="text-red-500">*</span></label>
              <input required type="text" value={account} onChange={(e) => setAccount(e.target.value)} className={inputClass} placeholder="Client name" />
            </div>
            <div>
              <label className={labelClass}>Assigned Rep <span className="text-red-500">*</span></label>
              <select required value={repId} onChange={(e) => setRepId(e.target.value)} className={`${inputClass} bg-white`}>
                <option value="">Select a rep...</option>
                {reps.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Close Date</label>
              <input type="date" value={closeDate} onChange={(e) => setCloseDate(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Payment Schedule</label>
              <select value={paymentSchedule} onChange={(e) => setPaymentSchedule(e.target.value as 'PRO_RATA' | 'MILESTONE')} className={`${inputClass} bg-white`}>
                <option value="PRO_RATA">Pro-rata</option>
                <option value="MILESTONE">Milestone-based</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Currency</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={`${inputClass} bg-white`}>
                <option value="USD">USD</option>
                <option value="AED">AED</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={labelClass}>Description</label>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} placeholder="Brief description of the deal..." />
            </div>
          </div>
        </div>

        {/* Financials */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Financial Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Contract Value ({currency}) <span className="text-red-500">*</span></label>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={contractValue || ''}
                onChange={(e) => setContractValue(parseFloat(e.target.value) || 0)}
                className={inputClass}
                placeholder="0.00"
              />
            </div>
            <div>
              <label className={labelClass}>Taxes ({currency})</label>
              <input type="number" min="0" step="0.01" value={taxes || ''} onChange={(e) => setTaxes(parseFloat(e.target.value) || 0)} className={inputClass} placeholder="0.00" />
            </div>
            <div>
              <label className={labelClass}>COGS / Direct Costs ({currency})</label>
              <input type="number" min="0" step="0.01" value={cogs || ''} onChange={(e) => setCogs(parseFloat(e.target.value) || 0)} className={inputClass} placeholder="0.00" />
            </div>
          </div>

          <div className="mt-4 p-3 bg-gray-50 rounded-md grid grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-gray-500">Total Pass-Through</p>
              <p className="font-semibold text-gray-900">
                {new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(totalPassThrough)}
              </p>
            </div>
            <div>
              <p className="text-gray-500">NCV (Net Contract Value)</p>
              <p className="font-semibold text-blue-700">
                {new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Math.max(0, contractValue - totalPassThrough - taxes))}
              </p>
            </div>
            <div>
              <p className="text-gray-500">Bid GM%</p>
              <p className={`font-semibold ${bidGmPct >= 30 ? 'text-green-700' : bidGmPct >= 20 ? 'text-yellow-700' : 'text-red-600'}`}>
                {bidGmPct.toFixed(1)}%
              </p>
            </div>
          </div>
        </div>

        {/* Pass-Through Breakdown */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-1">Pass-Through Cost Breakdown</h2>
          <p className="text-xs text-gray-500 mb-4">Enter individual pass-through items. These are excluded from NCV and commission calculations.</p>
          <PassThroughForm items={passThroughItems} onChange={setPassThroughItems} />
        </div>

        {/* Commission Preview */}
        <CommissionCalculator
          contractValue={contractValue}
          passThrough={totalPassThrough}
          taxes={taxes}
          bidGmPct={bidGmPct}
          collectionPct={0}
          quarterlyAttainmentPct={80}
        />

        {/* Notes */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Additional Notes</h2>
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={inputClass}
            placeholder="Any additional notes or context for this deal..."
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pb-6">
          <button
            type="button"
            onClick={() => router.back()}
            className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="bg-blue-600 text-white hover:bg-blue-700 px-6 py-2 rounded-md text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {submitting ? 'Creating...' : 'Create Deal'}
          </button>
        </div>
      </form>
    </div>
  );
}
