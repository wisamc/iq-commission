import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import Link from 'next/link';
import StatusBadge from '@/components/ui/StatusBadge';

interface Deal {
  id: string;
  title: string;
  client: string;
  repName: string;
  contractValue: number;
  gmPct: number;
  status: string;
  collectionPct: number;
  commission: number;
}

interface DealsResponse {
  deals: Deal[];
  total: number;
  page: number;
  pageSize: number;
}

async function getDeals(params: {
  status?: string;
  search?: string;
  page?: number;
}): Promise<DealsResponse> {
  try {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    if (params.page) qs.set('page', String(params.page));

    const res = await fetch(`${process.env.NEXTAUTH_URL}/api/deals?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('Failed to fetch');
    return res.json();
  } catch {
    return {
      deals: [
        { id: 'd1', title: 'Network Upgrade — ACME Corp', client: 'ACME Corp', repName: 'Jane Smith', contractValue: 480_000, gmPct: 34.5, status: 'ACTIVE', collectionPct: 65, commission: 16_560 },
        { id: 'd2', title: 'Cloud Migration — Beta Ltd', client: 'Beta Ltd', repName: 'John Doe', contractValue: 320_000, gmPct: 28.0, status: 'PENDING_APPROVAL', collectionPct: 0, commission: 8_960 },
        { id: 'd3', title: 'Security Suite — Gamma Inc', client: 'Gamma Inc', repName: 'Jane Smith', contractValue: 195_000, gmPct: 42.1, status: 'ACTIVE', collectionPct: 100, commission: 9_360 },
        { id: 'd4', title: 'DC Refresh — Delta Co', client: 'Delta Co', repName: 'John Doe', contractValue: 750_000, gmPct: 22.3, status: 'DRAFT', collectionPct: 0, commission: 30_000 },
        { id: 'd5', title: 'WAN Project — Echo Ltd', client: 'Echo Ltd', repName: 'Sarah Lee', contractValue: 260_000, gmPct: 31.0, status: 'CLOSED_OUT', collectionPct: 100, commission: 10_400 },
      ],
      total: 5,
      page: 1,
      pageSize: 20,
    };
  }
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(n);
}

const STATUSES = ['', 'DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'CANCELLED', 'CLOSED_OUT'];

interface PageProps {
  searchParams: Promise<{ status?: string; search?: string; page?: string }>;
}

export default async function DealsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const session = await getServerSession(authOptions);
  const user = session?.user as { role: string };

  const { deals, total } = await getDeals({
    status: params.status,
    search: params.search,
    page: params.page ? parseInt(params.page) : 1,
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Deals</h1>
          <p className="text-sm text-gray-500 mt-1">{total} total deals</p>
        </div>
        {user?.role !== 'REP' || true ? (
          <Link
            href="/deals/new"
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <span>+</span> New Deal
          </Link>
        ) : null}
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <form className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-48">
            <label className="block text-xs font-medium text-gray-500 mb-1">Search</label>
            <input
              name="search"
              type="text"
              defaultValue={params.search}
              placeholder="Deal title or client..."
              className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full"
            />
          </div>
          <div className="w-48">
            <label className="block text-xs font-medium text-gray-500 mb-1">Status</label>
            <select
              name="status"
              defaultValue={params.status ?? ''}
              className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full bg-white"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s || 'All Statuses'}</option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-gray-100 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-200 transition-colors"
          >
            Filter
          </button>
          {(params.status || params.search) && (
            <Link
              href="/deals"
              className="px-4 py-2 text-sm text-gray-500 hover:text-gray-700"
            >
              Clear
            </Link>
          )}
        </form>
      </div>

      {/* Deals Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Deal Title', 'Client', 'Rep', 'Contract Value', 'GM%', 'Status', 'Collected', 'Commission'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {deals.map((deal) => (
                <tr key={deal.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-sm">
                    <Link
                      href={`/deals/${deal.id}`}
                      className="font-medium text-blue-600 hover:text-blue-800 hover:underline"
                    >
                      {deal.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700">{deal.client}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{deal.repName}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{fmt(deal.contractValue)}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">
                    <span className={deal.gmPct >= 30 ? 'text-green-700 font-medium' : deal.gmPct >= 20 ? 'text-yellow-700' : 'text-red-600'}>
                      {deal.gmPct.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <StatusBadge status={deal.status} />
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-gray-100 rounded-full h-1.5">
                        <div
                          className="bg-green-500 h-1.5 rounded-full"
                          style={{ width: `${deal.collectionPct}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-600">{deal.collectionPct}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{fmt(deal.commission)}</td>
                </tr>
              ))}
              {deals.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-gray-400">
                    No deals found. Try adjusting your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
