'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import Modal from '@/components/ui/Modal';

interface MarginTier {
  minGmPct: number;
  maxGmPct: number | null;
  rate: number;
}

interface AcceleratorTier {
  minAttainmentPct: number;
  maxAttainmentPct: number | null;
  multiplier: number;
}

interface AnnualBonus {
  thresholdPct: number;
  bonusAmount: number;
}

interface Plan {
  id: string;
  name: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isDefault: boolean;
  payoutSplit: { upfrontPct: number; postCollectionPct: number };
  marginTiers: MarginTier[];
  acceleratorTiers: AcceleratorTier[];
  annualBonuses: AnnualBonus[];
}

const DEMO_PLANS: Plan[] = [
  {
    id: 'plan1',
    name: 'FY2026 Standard Plan',
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    isDefault: true,
    payoutSplit: { upfrontPct: 30, postCollectionPct: 70 },
    marginTiers: [
      { minGmPct: 40, maxGmPct: null, rate: 0.12 },
      { minGmPct: 30, maxGmPct: 40, rate: 0.10 },
      { minGmPct: 20, maxGmPct: 30, rate: 0.08 },
      { minGmPct: 10, maxGmPct: 20, rate: 0.05 },
      { minGmPct: 0, maxGmPct: 10, rate: 0.03 },
    ],
    acceleratorTiers: [
      { minAttainmentPct: 120, maxAttainmentPct: null, multiplier: 1.5 },
      { minAttainmentPct: 100, maxAttainmentPct: 120, multiplier: 1.25 },
      { minAttainmentPct: 80, maxAttainmentPct: 100, multiplier: 1.0 },
      { minAttainmentPct: 60, maxAttainmentPct: 80, multiplier: 0.75 },
      { minAttainmentPct: 0, maxAttainmentPct: 60, multiplier: 0.5 },
    ],
    annualBonuses: [
      { thresholdPct: 120, bonusAmount: 10_000 },
      { thresholdPct: 110, bonusAmount: 5_000 },
      { thresholdPct: 100, bonusAmount: 2_000 },
    ],
  },
  {
    id: 'plan2',
    name: 'FY2025 Standard Plan',
    effectiveFrom: '2025-01-01',
    effectiveTo: '2025-12-31',
    isDefault: false,
    payoutSplit: { upfrontPct: 25, postCollectionPct: 75 },
    marginTiers: [
      { minGmPct: 35, maxGmPct: null, rate: 0.10 },
      { minGmPct: 25, maxGmPct: 35, rate: 0.08 },
      { minGmPct: 15, maxGmPct: 25, rate: 0.06 },
      { minGmPct: 0, maxGmPct: 15, rate: 0.04 },
    ],
    acceleratorTiers: [
      { minAttainmentPct: 100, maxAttainmentPct: null, multiplier: 1.2 },
      { minAttainmentPct: 80, maxAttainmentPct: 100, multiplier: 1.0 },
      { minAttainmentPct: 0, maxAttainmentPct: 80, multiplier: 0.8 },
    ],
    annualBonuses: [
      { thresholdPct: 110, bonusAmount: 4_000 },
      { thresholdPct: 100, bonusAmount: 1_500 },
    ],
  },
];

function pct(n: number) { return `${(n * 100).toFixed(0)}%`; }
function fmt(n: number) { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(n); }

export default function PlansPage() {
  const { data: session } = useSession();
  const user = session?.user as { role: string } | undefined;
  const canEdit = user ? ['ADMIN', 'FINANCE'].includes(user.role) : false;

  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedPlan, setExpandedPlan] = useState<string | null>('plan1');
  const [showNewModal, setShowNewModal] = useState(false);

  useEffect(() => {
    fetch('/api/plans')
      .then((r) => r.json())
      .then((data) => setPlans(data.plans ?? DEMO_PLANS))
      .catch(() => setPlans(DEMO_PLANS))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Commission Plans</h1>
          <p className="text-sm text-gray-500 mt-1">Plan versions, margin tiers, and accelerators</p>
        </div>
        {canEdit && (
          <button
            onClick={() => setShowNewModal(true)}
            className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium transition-colors"
          >
            + New Plan Version
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400 text-sm">Loading plans...</div>
      ) : (
        <div className="space-y-4">
          {plans.map((plan) => (
            <div key={plan.id} className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              {/* Plan Header */}
              <button
                onClick={() => setExpandedPlan(expandedPlan === plan.id ? null : plan.id)}
                className="w-full flex items-center justify-between p-5 text-left hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-gray-900">{plan.name}</h2>
                      {plan.isDefault && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Effective: {plan.effectiveFrom}{plan.effectiveTo ? ` to ${plan.effectiveTo}` : ' (ongoing)'}
                    </p>
                  </div>
                </div>
                <svg
                  className={`w-5 h-5 text-gray-400 transition-transform ${expandedPlan === plan.id ? 'rotate-180' : ''}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {expandedPlan === plan.id && (
                <div className="border-t border-gray-100 p-5 space-y-6">
                  {/* Payout Split */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">Payout Split</h3>
                    <div className="flex gap-6 text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-blue-500" />
                        <span className="text-gray-600">Upfront on activation:</span>
                        <span className="font-semibold text-gray-900">{plan.payoutSplit.upfrontPct}%</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-green-500" />
                        <span className="text-gray-600">Post-collection:</span>
                        <span className="font-semibold text-gray-900">{plan.payoutSplit.postCollectionPct}%</span>
                      </div>
                    </div>
                  </div>

                  {/* Margin Tiers */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">Margin Tiers (Commission Rate by GM%)</h3>
                    <table className="w-full text-sm divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          {['GM% Range', 'Commission Rate'].map((h) => (
                            <th key={h} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {plan.marginTiers.map((tier, i) => (
                          <tr key={i} className="hover:bg-gray-50">
                            <td className="px-4 py-2 text-gray-700">
                              {tier.maxGmPct !== null ? `${tier.minGmPct}% – ${tier.maxGmPct}%` : `${tier.minGmPct}%+`}
                            </td>
                            <td className="px-4 py-2 font-semibold text-blue-700">{pct(tier.rate)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Quarterly Accelerators */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">Quarterly Attainment Accelerators</h3>
                    <table className="w-full text-sm divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          {['Attainment Range', 'Multiplier'].map((h) => (
                            <th key={h} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {plan.acceleratorTiers.map((tier, i) => (
                          <tr key={i} className="hover:bg-gray-50">
                            <td className="px-4 py-2 text-gray-700">
                              {tier.maxAttainmentPct !== null ? `${tier.minAttainmentPct}% – ${tier.maxAttainmentPct}%` : `${tier.minAttainmentPct}%+`}
                            </td>
                            <td className="px-4 py-2 font-semibold text-green-700">{tier.multiplier.toFixed(2)}x</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Annual Bonuses */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">Annual Bonus Thresholds</h3>
                    <table className="w-full text-sm divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          {['Annual Attainment Threshold', 'Bonus Amount'].map((h) => (
                            <th key={h} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {plan.annualBonuses.map((bonus, i) => (
                          <tr key={i} className="hover:bg-gray-50">
                            <td className="px-4 py-2 text-gray-700">{bonus.thresholdPct}% attainment</td>
                            <td className="px-4 py-2 font-semibold text-purple-700">{fmt(bonus.bonusAmount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* New Plan Modal */}
      <Modal isOpen={showNewModal} onClose={() => setShowNewModal(false)} title="New Plan Version" size="lg">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">Create a new commission plan version. The new plan must have a future effective date.</p>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Plan Name</label>
              <input type="text" className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full" placeholder="e.g. FY2027 Standard Plan" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Effective From</label>
              <input type="date" className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Effective To (leave blank if ongoing)</label>
              <input type="date" className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full" />
            </div>
          </div>
          <p className="text-xs text-gray-400 bg-yellow-50 border border-yellow-200 rounded-md px-3 py-2">
            Note: Detailed plan configuration (tiers, accelerators, bonuses) is managed via the plan configuration interface after creation.
          </p>
          <div className="flex gap-3 justify-end pt-2">
            <button onClick={() => setShowNewModal(false)} className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors">Cancel</button>
            <button className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium transition-colors">Create Plan</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
