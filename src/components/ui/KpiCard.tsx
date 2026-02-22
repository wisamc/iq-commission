interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  variant?: 'default' | 'blue' | 'green' | 'yellow' | 'red';
  icon?: string;
}

const VARIANT_STYLES: Record<string, { border: string; iconBg: string; valueColor: string }> = {
  default: { border: 'border-gray-200', iconBg: 'bg-gray-100', valueColor: 'text-gray-900' },
  blue: { border: 'border-blue-100', iconBg: 'bg-blue-50', valueColor: 'text-blue-700' },
  green: { border: 'border-green-100', iconBg: 'bg-green-50', valueColor: 'text-green-700' },
  yellow: { border: 'border-yellow-100', iconBg: 'bg-yellow-50', valueColor: 'text-yellow-700' },
  red: { border: 'border-red-100', iconBg: 'bg-red-50', valueColor: 'text-red-700' },
};

export default function KpiCard({
  title,
  value,
  subtitle,
  variant = 'default',
  icon,
}: KpiCardProps) {
  const styles = VARIANT_STYLES[variant];

  return (
    <div className={`bg-white rounded-lg shadow-sm border ${styles.border} p-5`}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-500 truncate">{title}</p>
          <p className={`mt-1 text-2xl font-bold ${styles.valueColor} truncate`}>{value}</p>
          {subtitle && (
            <p className="mt-1 text-xs text-gray-400 truncate">{subtitle}</p>
          )}
        </div>
        {icon && (
          <div className={`${styles.iconBg} rounded-lg p-2 ml-3 flex-shrink-0`}>
            <span className="text-xl leading-none">{icon}</span>
          </div>
        )}
      </div>
    </div>
  );
}
