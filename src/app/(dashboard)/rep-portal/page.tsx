import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import StatusBadge from '@/components/ui/StatusBadge';

interface MyDeal {
  id: string;
  title: string;
  client: string;
  contractValue: number;
  status: string;
  collectionPct: number;
  commission: number;
}

interface MyCommission {
  totalEarned: number;
  paidToDate: number;
  pendingAmount: number;
  quarterlyTarget: number;
  quarterlyActual: number;
  attainmentPct: number;
}

interface PayoutHistory {
  id: string;
  period: string;
  amount: number;
  date: string;
}

interface MyAdjustment {
  id: string;
  type: string;
  amount: number;
  reason: string;
  status: string;
  date: string;
}

async function getRepData(userId: string): Promise<{
  deals: MyDeal[];
  commission: MyCommission;
  payoutHistory: PayoutHistory[];
  adjustments: MyAdjustment[];
} | null> {
  try {
    const res = await fetch(`${process.env.NEXTAUTH_URL}/api/rep-portal?userId=${userId}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(n);
}

export default async function RepPortalPage() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { id: string; name: string; role: string };

  const apiData = await getRepData(user?.id ?? '');

  const data = apiData ?? {
    deals: [
      { id: 'd1', title: 'Network Upgrade — ACME Corp', client: 'ACME Corp', contractValue: 480_000, status: 'ACTIVE', collectionPct: 65, commission: 35_490 },
      { id: 'd3', title: 'Security Suite — Gamma Inc', client: 'Gamma Inc', contractValue: 195_000, status: 'ACTIVE', collectionPct: 100, commission: 9_360 },
      { id: 'd7', title: 'Firewall Upgrade — Omega Ltd', client: 'Omega Ltd', contractValue: 85_000, status: 'PENDING_APPROVAL', collectionPct: 0, commission: 5_100 },
    ],
    commission: {
      totalEarned: 49_950,
      paidToDate: 25_800,
      pendingAmount: 24_150,
      quarterlyTarget: 500_000,
      quarterlyActual: 430_000,
      attainmentPct: 86,
    },
    payoutHistory: [
      { id: 'p1', period: 'Q4 2025', amount: 25_800, date: '2026-01-15' },
      { id: 'p2', period: 'Q3 2025', amount: 18_200, date: '2025-10-15' },
      { id: 'p3', period: 'Q2 2025', amount: 14_600, date: '2025-07-15' },
    ],
    adjustments: [
      { id: 'a1', type: 'DEDUCTION', amount: -2_500, reason: 'Revenue share adjustment', status: 'APPROVED', date: '2026-02-10' },
    ],
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Commission Portal</h1>
        <p className="text-sm text-gray-500 mt-1">Welcome back, {user?.name}. Your personal commission overview.</p>
      </div>

      {/* Commission Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total Earned (QTD)', value: fmt(data.commission.totalEarned), color: 'text-blue-700', bg: 'bg-blue-50 border-blue-100' },
          { label: 'Paid to Date', value: fmt(data.commission.paidToDate), color: 'text-green-700', bg: 'bg-green-50 border-green-100' },
          { label: 'Pending Payout', value: fmt(data.commission.pendingAmount), color: 'text-yellow-700', bg: 'bg-yellow-50 border-yellow-100' },
        ].map((card) => (
          <div key={card.label} className={`rounded-lg border p-5 ${card.bg}`}>
            <p className="text-sm font-medium text-gray-500">{card.label}</p>
            <p className={`text-2xl font-bold mt-1 ${card.color}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {/* Quarterly Attainment */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Current Quarter Attainment</h2>
        <div className="flex items-center justify-between mb-2 text-sm">
          <span className="text-gray-600">Progress toward Q1 2026 target</span>
          <span className={`font-bold text-lg ${data.commission.attainmentPct >= 100 ? 'text-green-600' : data.commission.attainmentPct >= 75 ? 'text-yellow-600' : 'text-red-600'}`}>
            {data.commission.attainmentPct}%
          </span>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-4 overflow-hidden">
          <div
            className={`h-4 rounded-full transition-all ${data.commission.attainmentPct >= 100 ? 'bg-green-500' : data.commission.attainmentPct >= 75 ? 'bg-yellow-400' : 'bg-red-400'}`}
            style={{ width: `${Math.min(data.commission.attainmentPct, 100)}%` }}
          />
        </div>
        <div className="flex justify-between mt-2 text-xs text-gray-500">
          <span>{fmt(data.commission.quarterlyActual)} achieved</span>
          <span>Target: {fmt(data.commission.quarterlyTarget)}</span>
        </div>
      </div>

      {/* My Deals */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">My Deals</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Deal', 'Client', 'Contract Value', 'Status', 'Collected', 'Commission'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.deals.map((deal) => (
                <tr key={deal.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-blue-600">{deal.title}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{deal.client}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{fmt(deal.contractValue)}</td>
                  <td className="px-4 py-3 text-sm"><StatusBadge status={deal.status} /></td>
                  <td className="px-4 py-3 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-14 bg-gray-100 rounded-full h-1.5">
                        <div className="bg-green-500 h-1.5 rounded-full" style={{ width: `${deal.collectionPct}%` }} />
                      </div>
                      <span className="text-xs text-gray-600">{deal.collectionPct}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm font-semibold text-gray-900">{fmt(deal.commission)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payout History + Adjustments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-base font-semibold text-gray-900">Payout History</h2>
          </div>
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Period', 'Amount', 'Date'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.payoutHistory.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{p.period}</td>
                  <td className="px-4 py-3 text-sm font-semibold text-green-700">{fmt(p.amount)}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{new Date(p.date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                </tr>
              ))}
              {data.payoutHistory.length === 0 && (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-sm text-gray-400">No payout history.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-base font-semibold text-gray-900">My Adjustments</h2>
          </div>
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Type', 'Amount', 'Reason', 'Status'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.adjustments.map((a) => (
                <tr key={a.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{a.type}</td>
                  <td className={`px-4 py-3 text-sm font-semibold ${a.amount < 0 ? 'text-red-600' : 'text-green-700'}`}>{fmt(a.amount)}</td>
                  <td className="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">{a.reason}</td>
                  <td className="px-4 py-3 text-sm"><StatusBadge status={a.status} /></td>
                </tr>
              ))}
              {data.adjustments.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-400">No adjustments.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
