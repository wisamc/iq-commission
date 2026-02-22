'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/ui/Modal';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  createdAt: string;
}

const ROLES = ['ADMIN', 'FINANCE', 'SALES_OPS', 'SALES_MANAGER', 'REP'];

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrator',
  FINANCE: 'Finance',
  SALES_OPS: 'Sales Operations',
  SALES_MANAGER: 'Sales Manager',
  REP: 'Sales Rep',
};

const ROLE_COLORS: Record<string, string> = {
  ADMIN: 'bg-red-100 text-red-700',
  FINANCE: 'bg-purple-100 text-purple-700',
  SALES_OPS: 'bg-blue-100 text-blue-700',
  SALES_MANAGER: 'bg-yellow-100 text-yellow-700',
  REP: 'bg-green-100 text-green-700',
};

const DEMO_USERS: User[] = [
  { id: 'u1', name: 'Alice Admin', email: 'alice@company.com', role: 'ADMIN', active: true, createdAt: '2025-01-10T00:00:00Z' },
  { id: 'u2', name: 'Frank Finance', email: 'frank@company.com', role: 'FINANCE', active: true, createdAt: '2025-01-15T00:00:00Z' },
  { id: 'u3', name: 'Sam Ops', email: 'sam@company.com', role: 'SALES_OPS', active: true, createdAt: '2025-02-01T00:00:00Z' },
  { id: 'u4', name: 'Mike Manager', email: 'mike@company.com', role: 'SALES_MANAGER', active: true, createdAt: '2025-02-05T00:00:00Z' },
  { id: 'u5', name: 'Jane Smith', email: 'jane@company.com', role: 'REP', active: true, createdAt: '2025-03-01T00:00:00Z' },
  { id: 'u6', name: 'John Doe', email: 'john@company.com', role: 'REP', active: true, createdAt: '2025-03-05T00:00:00Z' },
  { id: 'u7', name: 'Sarah Lee', email: 'sarah@company.com', role: 'REP', active: true, createdAt: '2025-03-10T00:00:00Z' },
  { id: 'u8', name: 'Mark Chen', email: 'mark@company.com', role: 'REP', active: false, createdAt: '2025-04-01T00:00:00Z' },
];

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function UsersPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const user = session?.user as { role: string } | undefined;

  useEffect(() => {
    if (user && user.role !== 'ADMIN') {
      router.replace('/dashboard');
    }
  }, [user, router]);

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [toggleLoading, setToggleLoading] = useState('');

  const [form, setForm] = useState({ name: '', email: '', role: 'REP', password: '' });

  useEffect(() => {
    fetch('/api/users')
      .then((r) => r.json())
      .then((data) => setUsers(data.users ?? DEMO_USERS))
      .catch(() => setUsers(DEMO_USERS))
      .finally(() => setLoading(false));
  }, []);

  async function handleToggleActive(userId: string, currentActive: boolean) {
    setToggleLoading(userId);
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !currentActive }),
      });
      if (!res.ok) throw new Error();
      setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, active: !currentActive } : u));
    } catch { /* silent */ }
    setToggleLoading('');
  }

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormSubmitting(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error('Failed to create user');
      const newUser = await res.json();
      setUsers((prev) => [newUser, ...prev]);
      setShowAddModal(false);
      setForm({ name: '', email: '', role: 'REP', password: '' });
    } catch {
      setFormError('Failed to create user. Please try again.');
    } finally {
      setFormSubmitting(false);
    }
  }

  if (user && user.role !== 'ADMIN') {
    return null;
  }

  const inputClass = 'border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full';
  const labelClass = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Users</h1>
          <p className="text-sm text-gray-500 mt-1">{users.filter((u) => u.active).length} active users</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium transition-colors"
        >
          + Add User
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Name', 'Email', 'Role', 'Status', 'Joined', 'Actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-400">Loading...</td></tr>
              ) : users.map((u) => (
                <tr key={u.id} className={`hover:bg-gray-50 transition-colors ${!u.active ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{u.name}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{u.email}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${ROLE_COLORS[u.role]}`}>
                      {ROLE_LABELS[u.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${u.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                      {u.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">{fmtDate(u.createdAt)}</td>
                  <td className="px-4 py-3 text-sm">
                    <button
                      onClick={() => handleToggleActive(u.id, u.active)}
                      disabled={toggleLoading === u.id}
                      className={`text-xs font-medium px-2 py-1 rounded transition-colors disabled:opacity-50 ${
                        u.active
                          ? 'text-red-600 hover:bg-red-50'
                          : 'text-green-600 hover:bg-green-50'
                      }`}
                    >
                      {toggleLoading === u.id ? '...' : u.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && users.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-400">No users found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add User Modal */}
      <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title="Add User" size="md">
        <form onSubmit={handleAddUser} className="space-y-4">
          {formError && <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-sm text-red-700">{formError}</div>}
          <div>
            <label className={labelClass}>Full Name <span className="text-red-500">*</span></label>
            <input required type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} placeholder="Jane Smith" />
          </div>
          <div>
            <label className={labelClass}>Email <span className="text-red-500">*</span></label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputClass} placeholder="jane@company.com" />
          </div>
          <div>
            <label className={labelClass}>Role <span className="text-red-500">*</span></label>
            <select required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={`${inputClass} bg-white`}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Initial Password <span className="text-red-500">*</span></label>
            <input required type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputClass} placeholder="Temporary password" />
            <p className="text-xs text-gray-400 mt-1">User should change this on first login.</p>
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" onClick={() => setShowAddModal(false)} className="border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-md text-sm font-medium transition-colors">Cancel</button>
            <button type="submit" disabled={formSubmitting} className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 transition-colors">
              {formSubmitting ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
