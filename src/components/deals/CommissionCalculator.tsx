'use client';

interface CommissionCalculatorProps {
  contractValue: number;
  passThrough: number;
  taxes: number;
  bidGmPct: number;
  collectionPct: number;
  quarterlyAttainmentPct: number;
}

// Commission engine logic (simplified inline replica)
function computeCommission(params: CommissionCalculatorProps) {
  const { contractValue, passThrough, taxes, bidGmPct, collectionPct, quarterlyAttainmentPct } = params;

  // NCV = Contract Value - Pass-Through Costs - Taxes
  const ncv = Math.max(0, contractValue - passThrough - taxes);

  // Gross Margin = NCV * bidGmPct
  const grossMargin = ncv * (bidGmPct / 100);

  // Base commission rate from margin tiers
  let baseRate = 0;
  if (bidGmPct >= 40) baseRate = 0.12;
  else if (bidGmPct >= 30) baseRate = 0.10;
  else if (bidGmPct >= 20) baseRate = 0.08;
  else if (bidGmPct >= 10) baseRate = 0.05;
  else baseRate = 0.03;

  // Base commission on NCV
  const baseCommission = ncv * baseRate;

  // Quarterly attainment multiplier
  let multiplier = 1.0;
  if (quarterlyAttainmentPct >= 120) multiplier = 1.5;
  else if (quarterlyAttainmentPct >= 100) multiplier = 1.25;
  else if (quarterlyAttainmentPct >= 80) multiplier = 1.0;
  else if (quarterlyAttainmentPct >= 60) multiplier = 0.75;
  else multiplier = 0.5;

  const totalCommission = baseCommission * multiplier;

  // Upfront: 30% paid on deal activation
  const upfront = totalCommission * 0.3;

  // Post-collection: 70% based on collection %
  const postCollection = totalCommission * 0.7 * (collectionPct / 100);

  return {
    ncv,
    grossMargin,
    baseRate,
    baseCommission,
    multiplier,
    totalCommission,
    upfront,
    postCollection,
  };
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
}

function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`;
}

export default function CommissionCalculator(props: CommissionCalculatorProps) {
  const result = computeCommission(props);

  const rows: { label: string; value: string; highlight?: boolean }[] = [
    { label: 'Net Contract Value (NCV)', value: fmt(result.ncv) },
    { label: 'Gross Margin', value: `${fmt(result.grossMargin)} (${props.bidGmPct.toFixed(1)}%)` },
    { label: 'Base Commission Rate', value: pct(result.baseRate) },
    { label: 'Base Commission', value: fmt(result.baseCommission) },
    { label: 'Attainment Multiplier', value: `${result.multiplier.toFixed(2)}x` },
    { label: 'Total Commission', value: fmt(result.totalCommission), highlight: true },
    { label: 'Upfront (30% on activation)', value: fmt(result.upfront) },
    {
      label: `Post-Collection (70% × ${props.collectionPct.toFixed(0)}% collected)`,
      value: fmt(result.postCollection),
    },
  ];

  return (
    <div className="bg-blue-50 border border-blue-100 rounded-lg p-5">
      <h3 className="text-sm font-semibold text-blue-900 mb-4">Commission Estimate (Live Preview)</h3>
      <div className="space-y-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className={`flex items-center justify-between py-1.5 px-3 rounded ${
              row.highlight ? 'bg-blue-600 text-white' : 'bg-white bg-opacity-60'
            }`}
          >
            <span className={`text-xs ${row.highlight ? 'font-semibold text-white' : 'text-gray-600'}`}>
              {row.label}
            </span>
            <span className={`text-sm font-semibold ${row.highlight ? 'text-white' : 'text-gray-900'}`}>
              {row.value}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-blue-600">
        * Estimate only. Final commission subject to plan terms and approval.
      </p>
    </div>
  );
}
