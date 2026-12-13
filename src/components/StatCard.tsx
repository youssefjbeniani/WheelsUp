import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface StatCardProps {
  title: string;
  value: string;
  detail?: ReactNode;
  icon?: LucideIcon;
}

export function StatCard({ title, value, detail, icon: Icon }: StatCardProps) {
  return (
    <div className="dashboard-metric">
      <dt>{Icon && <span className="dashboard-metric-icon"><Icon size={17} aria-hidden="true" /></span>}{title}</dt>
      <dd><bdi dir="ltr">{value}</bdi></dd>
      {detail && <dd className="dashboard-metric-detail">{detail}</dd>}
    </div>
  );
}
