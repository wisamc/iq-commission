'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';

interface NavItem {
  label: string;
  href: string;
  icon: string;
  roles?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: '📊' },
  { label: 'Deals', href: '/deals', icon: '📋' },
  { label: 'Collections', href: '/collections', icon: '💰' },
  { label: 'Targets', href: '/targets', icon: '🎯' },
  { label: 'Plans', href: '/plans', icon: '⚙️', roles: ['ADMIN', 'FINANCE', 'SALES_OPS', 'SALES_MANAGER'] },
  { label: 'Payout Runs', href: '/payout-runs', icon: '📄' },
  { label: 'Adjustments', href: '/adjustments', icon: '🔧' },
  { label: 'Users', href: '/users', icon: '👥', roles: ['ADMIN', 'FINANCE', 'SALES_OPS', 'SALES_MANAGER'] },
  { label: 'Audit Log', href: '/audit-log', icon: '📜', roles: ['ADMIN', 'FINANCE', 'SALES_OPS', 'SALES_MANAGER'] },
];

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrator',
  FINANCE: 'Finance',
  SALES_OPS: 'Sales Operations',
  SALES_MANAGER: 'Sales Manager',
  REP: 'Sales Rep',
};

interface SidebarProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export default function Sidebar({ user }: SidebarProps) {
  const pathname = usePathname();

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (!item.roles) return true;
    return item.roles.includes(user.role);
  });

  function isActive(href: string) {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname.startsWith(href);
  }

  return (
    <aside className="w-64 bg-gray-900 flex flex-col h-full flex-shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-gray-800">
        <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center flex-shrink-0">
          <span className="text-white text-sm font-bold">IQ</span>
        </div>
        <div>
          <p className="text-white font-semibold text-sm leading-tight">IQ Commission</p>
          <p className="text-gray-400 text-xs">Management System</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {visibleItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
              }`}
            >
              <span className="text-base leading-none">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="border-t border-gray-800 px-4 py-4">
        <div className="mb-3">
          <p className="text-white text-sm font-medium truncate">{user.name}</p>
          <p className="text-gray-400 text-xs truncate">{ROLE_LABELS[user.role] ?? user.role}</p>
        </div>
        <button
          onClick={() => signOut({ callbackUrl: '/login' })}
          className="w-full text-left text-xs text-gray-400 hover:text-white transition-colors py-1.5 px-2 rounded hover:bg-gray-800"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}
