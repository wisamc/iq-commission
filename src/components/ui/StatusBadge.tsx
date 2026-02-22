interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

const STATUS_CONFIG: Record<string, { label: string; classes: string }> = {
  // Deal statuses
  DRAFT: { label: 'Draft', classes: 'bg-gray-100 text-gray-700' },
  PENDING_APPROVAL: { label: 'Pending Approval', classes: 'bg-yellow-100 text-yellow-800' },
  ACTIVE: { label: 'Active', classes: 'bg-green-100 text-green-800' },
  CANCELLED: { label: 'Cancelled', classes: 'bg-red-100 text-red-700' },
  CLOSED_OUT: { label: 'Closed Out', classes: 'bg-blue-100 text-blue-800' },
  // Payout run statuses
  LOCKED: { label: 'Locked', classes: 'bg-blue-100 text-blue-800' },
  APPROVED: { label: 'Approved', classes: 'bg-green-100 text-green-800' },
  // Adjustment statuses
  PENDING: { label: 'Pending', classes: 'bg-yellow-100 text-yellow-800' },
  REJECTED: { label: 'Rejected', classes: 'bg-red-100 text-red-700' },
  // Generic
  ACTIVE_DEFAULT: { label: 'Active', classes: 'bg-green-100 text-green-800' },
  INACTIVE: { label: 'Inactive', classes: 'bg-gray-100 text-gray-600' },
};

export default function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? {
    label: status,
    classes: 'bg-gray-100 text-gray-700',
  };

  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm';

  return (
    <span
      className={`inline-flex items-center rounded-full font-medium ${sizeClasses} ${config.classes}`}
    >
      {config.label}
    </span>
  );
}
