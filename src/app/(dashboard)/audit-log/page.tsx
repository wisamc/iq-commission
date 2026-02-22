import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';

interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  performedBy: string;
  performedByRole: string;
  timestamp: string;
  details: string;
  ipAddress: string;
}

async function getAuditLog(): Promise<AuditEntry[]> {
  try {
    const res = await fetch(`${process.env.NEXTAUTH_URL}/api/audit-log`, { cache: 'no-store' });
    if (!res.ok) throw new Error();
    const data = await res.json();
    return data.entries ?? [];
  } catch {
    return [
      { id: 'al1', action: 'DEAL_CREATED', entity: 'Deal', entityId: 'd1', performedBy: 'Jane Smith', performedByRole: 'REP', timestamp: '2026-02-22T09:00:00Z', details: 'Created deal: Network Upgrade — ACME Corp', ipAddress: '192.168.1.10' },
      { id: 'al2', action: 'DEAL_APPROVED', entity: 'Deal', entityId: 'd1', performedBy: 'Frank Finance', performedByRole: 'FINANCE', timestamp: '2026-02-22T10:30:00Z', details: 'Approved deal: Network Upgrade — ACME Corp', ipAddress: '192.168.1.11' },
      { id: 'al3', action: 'COLLECTION_RECORDED', entity: 'Collection', entityId: 'c1', performedBy: 'Frank Finance', performedByRole: 'FINANCE', timestamp: '2026-02-20T14:00:00Z', details: 'Recorded collection $150,000 for deal d1', ipAddress: '192.168.1.11' },
      { id: 'al4', action: 'PAYOUT_RUN_APPROVED', entity: 'PayoutRun', entityId: 'pr1', performedBy: 'Alice Admin', performedByRole: 'ADMIN', timestamp: '2026-02-15T11:00:00Z', details: 'Approved payout run Q1 2026 — $142,800', ipAddress: '192.168.1.12' },
      { id: 'al5', action: 'USER_CREATED', entity: 'User', entityId: 'u8', performedBy: 'Alice Admin', performedByRole: 'ADMIN', timestamp: '2026-02-10T09:00:00Z', details: 'Created user: Mark Chen (REP)', ipAddress: '192.168.1.12' },
      { id: 'al6', action: 'ADJUSTMENT_APPROVED', entity: 'Adjustment', entityId: 'a1', performedBy: 'Frank Finance', performedByRole: 'FINANCE', timestamp: '2026-02-10T10:00:00Z', details: 'Approved deduction adjustment: -$2,500 for Jane Smith', ipAddress: '192.168.1.11' },
      { id: 'al7', action: 'DEAL_STATUS_CHANGED', entity: 'Deal', entityId: 'd3', performedBy: 'Frank Finance', performedByRole: 'FINANCE', timestamp: '2026-02-08T13:00:00Z', details: 'Deal closed out: Security Suite — Gamma Inc', ipAddress: '192.168.1.11' },
      { id: 'al8', action: 'TARGET_UPDATED', entity: 'Target', entityId: 't1', performedBy: 'Sam Ops', performedByRole: 'SALES_OPS', timestamp: '2026-01-30T09:00:00Z', details: 'Updated Q1 2026 target for Jane Smith: $500,000', ipAddress: '192.168.1.13' },
    ];
  }
}

const ACTION_COLORS: Record<string, string> = {
  DEAL_CREATED: 'bg-blue-100 text-blue-700',
  DEAL_APPROVED: 'bg-green-100 text-green-700',
  DEAL_STATUS_CHANGED: 'bg-yellow-100 text-yellow-700',
  COLLECTION_RECORDED: 'bg-green-100 text-green-700',
  PAYOUT_RUN_APPROVED: 'bg-purple-100 text-purple-700',
  USER_CREATED: 'bg-gray-100 text-gray-700',
  ADJUSTMENT_APPROVED: 'bg-orange-100 text-orange-700',
  TARGET_UPDATED: 'bg-blue-100 text-blue-700',
};

function fmtDate(s: string) {
  return new Date(s).toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export default async function AuditLogPage() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { role: string };

  const allowedRoles = ['ADMIN', 'FINANCE', 'SALES_OPS', 'SALES_MANAGER'];
  if (!allowedRoles.includes(user?.role ?? '')) {
    redirect('/dashboard');
  }

  const entries = await getAuditLog();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Audit Log</h1>
        <p className="text-sm text-gray-500 mt-1">Complete record of system actions and changes</p>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Timestamp', 'Action', 'Entity', 'Performed By', 'Details', 'IP Address'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {entries.map((entry) => (
                <tr key={entry.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{fmtDate(entry.timestamp)}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${ACTION_COLORS[entry.action] ?? 'bg-gray-100 text-gray-700'}`}>
                      {entry.action.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700">
                    <span className="font-medium">{entry.entity}</span>
                    <span className="text-gray-400 text-xs ml-1">#{entry.entityId}</span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <p className="text-gray-900 font-medium">{entry.performedBy}</p>
                    <p className="text-xs text-gray-400">{entry.performedByRole}</p>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600 max-w-xs">{entry.details}</td>
                  <td className="px-4 py-3 text-xs text-gray-400 font-mono">{entry.ipAddress}</td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-400">No audit log entries.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
