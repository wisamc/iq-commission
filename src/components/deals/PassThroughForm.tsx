'use client';

interface PassThroughItem {
  key: string;
  label: string;
  description: string;
  amount: number;
}

interface PassThroughFormProps {
  items: PassThroughItem[];
  onChange: (items: PassThroughItem[]) => void;
}

const DEFAULT_ITEMS: Omit<PassThroughItem, 'description' | 'amount'>[] = [
  { key: 'hardware', label: 'Hardware (at cost)' },
  { key: 'software', label: 'Software Licenses (at cost)' },
  { key: 'subcontractor', label: 'Subcontractor Fees' },
  { key: 'shipping', label: 'Shipping & Customs' },
  { key: 'authority', label: 'Authority / Permit Fees' },
  { key: 'other', label: 'Other' },
];

export function getDefaultPassThroughItems(): PassThroughItem[] {
  return DEFAULT_ITEMS.map((d) => ({ ...d, description: '', amount: 0 }));
}

function fmt(n: number) {
  if (isNaN(n)) return '$0';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(n);
}

export default function PassThroughForm({ items, onChange }: PassThroughFormProps) {
  const total = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  function updateItem(key: string, field: 'description' | 'amount', value: string) {
    const updated = items.map((item) => {
      if (item.key !== key) return item;
      return {
        ...item,
        [field]: field === 'amount' ? (value === '' ? 0 : parseFloat(value) || 0) : value,
      };
    });
    onChange(updated);
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-12 gap-2 pb-1 border-b border-gray-200">
        <div className="col-span-4 text-xs font-medium text-gray-500 uppercase">Item</div>
        <div className="col-span-5 text-xs font-medium text-gray-500 uppercase">Description / Notes</div>
        <div className="col-span-3 text-xs font-medium text-gray-500 uppercase text-right">Amount</div>
      </div>

      {items.map((item) => (
        <div key={item.key} className="grid grid-cols-12 gap-2 items-center">
          <div className="col-span-4">
            <span className="text-sm text-gray-700">{item.label}</span>
          </div>
          <div className="col-span-5">
            <input
              type="text"
              value={item.description}
              onChange={(e) => updateItem(item.key, 'description', e.target.value)}
              placeholder="Optional notes"
              className="border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full"
            />
          </div>
          <div className="col-span-3">
            <input
              type="number"
              value={item.amount === 0 ? '' : item.amount}
              onChange={(e) => updateItem(item.key, 'amount', e.target.value)}
              placeholder="0"
              min="0"
              step="0.01"
              className="border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full text-right"
            />
          </div>
        </div>
      ))}

      <div className="flex justify-between items-center pt-2 border-t border-gray-200">
        <span className="text-sm font-medium text-gray-700">Total Pass-Through</span>
        <span className="text-sm font-semibold text-gray-900">{fmt(total)}</span>
      </div>
    </div>
  );
}
