import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import KpiCard from '@/components/ui/KpiCard';
import StatusBadge from '@/components/ui/StatusBadge';
import Link from 'next/link';

interface DashboardStats {
  totalBookings: number;
  totalCollected: number;
  commissionsEarned: number;
  pendingPayout: number;
  dealStatusBreakdown: { status: string; count: number; value: number }[];
  recentCollections: {
    id: string;
    date: string;
    dealTitle: string;
    client: string;
    rep: string;
    amount: number;
    reference: string;
  }[];
  agingDeals: {
    id: string;
    dealTitle: string;
    client: string;
    rep: string;
    lastCollectionDays: number;
    outstandingAmount: number;
  }[];
  repAttainment: {
    repId: string;
    repName: string;
    target: number;
    actual: number;
    attainmentPct: number;
  }[];
}

async function getDashboardStats(token: string): Promise<DashboardStats | null> {
  try {
    const res = await fetch(`${process.env.NEXTAUTH_URL}/api/dashboard`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
}

const STATUS_ORDER = ['ACTIVE', 'PENDING_APPROVAL', 'DRAFT', 'CLOSED_OUT', 'CANCELLED'];
const STATUS_COLORS: Record<string, string> = {
  ACTIVE: 'bg-green-500',
  PENDING_APPROVAL: 'bg-yellow-400',
  DRAFT: 'bg-gray-400',
  CLOSED_OUT: 'bg-blue-500',
  CANCELLED: 'bg-red-400',
};

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { id: string; name: string; email: string; role: string };

  // In production pass real token; here we pass a placeholder
  const stats = await getDashboardStats('server-session');

  // Fallback demo data when API is unavailable
  const data: DashboardStats = stats ?? {
    totalBookings: 4_820_000,
    totalCollected: 3_150_000,
    commissionsEarned: 287_400,
    pendingPayout: 42_600,
    dealStatusBreakdown: [
      { status: 'ACTIVE', count: 18, value: 2_400_000 },
      { status: 'PENDING_APPROVAL', count: 4, value: 680_000 },
      { status: 'DRAFT', count: 7, value: 940_000 },
      { status: 'CLOSED_OUT', count: 12, value: 1_200_000 },
      { status: 'CANCELLED', count: 3, value: 320_000 },
    ],
    recentCollections: [
      { id: '1', date: '2026-02-20', dealTitle: 'Network Upgrade — ACME', client: 'ACME Corp', rep: 'Jane Smith', amount: 120_000, reference: 'TXN-2402-001' },
      { id: '2', date: '2026-02-18', dealTitle: 'Cloud Migration — Beta Ltd', client: 'Beta Ltd', rep: 'John Doe', amount: 85_000, reference: 'TXN-2402-002' },
      { id: '3', date: '2026-02-15', dealTitle: 'Security Suite — Gamma', client: 'Gamma Inc', rep: 'Jane Smith', amount: 42_500, reference: 'TXN-2402-003' },
    ],
    agingDeals: [
      { id: 'd1', dealTitle: 'DC Refresh — Delta Co', client: 'Delta Co', rep: 'John Doe', lastCollectionDays: 62, outstandingAmount: 340_000 },
      { id: 'd2', dealTitle: 'WAN Project — Echo Ltd', client: 'Echo Ltd', rep: 'Sarah Lee', lastCollectionDays: 48, outstandingAmount: 210_000 },
    ],
    repAttainment: [
      { repId: 'r1', repName: 'Jane Smith', target: 500_000, actual: 430_000, attainmentPct: 86 },
      { repId: 'r2', repName: 'John Doe', target: 400_000, actual: 312_000, attainmentPct: 78 },
      { repId: 'r3', repName: 'Sarah Lee', target: 450_000, actual: 495_000, attainmentPct: 110 },
      { repId: 'r4', repName: 'Mark Chen', target: 350_000, actual: 280_000, attainmentPct: 80 },
    ],
  };

  const totalDeals = data.dealStatusBreakdown.reduce((s, d) => s + d.count, 0);
  const maxDeals = Math.max(...data.dealStatusBreakdown.map((d) => d.count), 1);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-500 mt-1">
          Welcome back, {user?.name}. Here is your commission overview.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Bookings"
          value={fmt(data.totalBookings)}
          subtitle="All active + closed deals"
          variant="default"
          icon="📋"
        />
        <KpiCard
          title="Total Collected"
          value={fmt(data.totalCollected)}
          subtitle={`${((data.totalCollected / data.totalBookings) * 100).toFixed(0)}% of bookings`}
          variant="green"
          icon="💰"
        />
        <KpiCard
          title="Commissions Earned"
          value={fmt(data.commissionsEarned)}
          subtitle="Current quarter YTD"
          variant="blue"
          icon="⭐"
        />
        <KpiCard
          title="Pending Payout"
          value={fmt(data.pendingPayout)}
          subtitle="Awaiting approval"
          variant="yellow"
          icon="⏳"
        />
      </div>

      {/* Deal Status Breakdown + Recent Collections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Breakdown */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Deal Status Breakdown</h2>
          <p className="text-xs text-gray-500 mb-4">{totalDeals} total deals</p>
          <div className="space-y-3">
            {STATUS_ORDER.map((status) => {
              const entry = data.dealStatusBreakdown.find((d) => d.status === status);
              if (!entry) return null;
              const pct = Math.round((entry.count / maxDeals) * 100);
              return (
                <div key={status}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className={`inline-block w-2.5 h-2.5 rounded-full ${STATUS_COLORS[status]}`} />
                      <span className="text-sm text-gray-700">
                        {status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-gray-400">{fmt(entry.value)}</span>
                      <span className="text-sm font-medium text-gray-900 w-6 text-right">{entry.count}</span>
                    </div>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2">
                    <div
                      className={`${STATUS_COLORS[status]} h-2 rounded-full transition-all`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Collections */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-900">Recent Collections</h2>
            <Link href="/collections" className="text-xs text-blue-600 hover:text-blue-700 font-medium">
              View all
            </Link>
          </div>
          <div className="space-y-3">
            {data.recentCollections.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{c.dealTitle}</p>
                  <p className="text-xs text-gray-400">{c.rep} &middot; {c.date}</p>
                </div>
                <div className="text-right ml-4 flex-shrink-0">
                  <p className="text-sm font-semibold text-green-700">{fmt(c.amount)}</p>
                  <p className="text-xs text-gray-400">{c.reference}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Aging Deals */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Stale Collection — Aging Deals</h2>
            <p className="text-xs text-gray-500 mt-0.5">Deals with no collection activity in over 45 days</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Deal', 'Client', 'Rep', 'Days Since Last Collection', 'Outstanding Amount'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.agingDeals.map((d) => (
                <tr key={d.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm">
                    <Link href={`/deals/${d.id}`} className="text-blue-600 hover:underline font-medium">{d.dealTitle}</Link>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700">{d.client}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{d.rep}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`font-semibold ${d.lastCollectionDays >= 60 ? 'text-red-600' : 'text-yellow-600'}`}>
                      {d.lastCollectionDays} days
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{fmt(d.outstandingAmount)}</td>
                </tr>
              ))}
              {data.agingDeals.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-400">No aging deals. Great work!</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rep Attainment */}
      {user?.role !== 'REP' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-900">Current Quarter Attainment</h2>
            <Link href="/targets" className="text-xs text-blue-600 hover:text-blue-700 font-medium">Manage targets</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {['Rep', 'Target', 'Actual', 'Attainment', 'Progress'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.repAttainment.map((r) => (
                  <tr key={r.repId} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">{r.repName}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{fmt(r.target)}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{fmt(r.actual)}</td>
                    <td className="px-4 py-3 text-sm font-semibold">
                      <span className={r.attainmentPct >= 100 ? 'text-green-600' : r.attainmentPct >= 75 ? 'text-yellow-600' : 'text-red-600'}>
                        {r.attainmentPct}%
                      </span>
                    </td>
                    <td className="px-4 py-3 w-40">
                      <div className="w-full bg-gray-100 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${r.attainmentPct >= 100 ? 'bg-green-500' : r.attainmentPct >= 75 ? 'bg-yellow-400' : 'bg-red-400'}`}
                          style={{ width: `${Math.min(r.attainmentPct, 100)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
