import React from 'react';
import { LucideIcon } from 'lucide-react';
import { GlassCard } from './GlassCard';
import { cn } from '../../lib/utils';

export interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  badge?: string;
  icon?: LucideIcon;
  trend?: {
    value: string;
    isPositive?: boolean;
  };
  className?: string;
  onClick?: () => void;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtitle,
  badge,
  icon: Icon,
  trend,
  className,
  onClick,
}) => {
  return (
    <GlassCard
      hoverEffect={!!onClick}
      onClick={onClick}
      className={cn('p-4 sm:p-5 rounded-2xl min-w-0', onClick && 'cursor-pointer', className)}
    >
      <div className="flex items-center justify-between mb-2 gap-2 min-w-0">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#78616C] truncate">
          {title}
        </span>
        {Icon && (
          <div className="w-8 h-8 rounded-xl bg-[#FDF2F5] border border-[#FCE8EC] flex items-center justify-center text-[#B82E69] shrink-0">
            <Icon className="w-4 h-4" strokeWidth={2} />
          </div>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2 min-w-0">
        <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-[#18191B] tabular-nums truncate">
          {value}
        </div>
        {badge && (
          <span className="text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FCE8EC] text-[#9D2558] shrink-0 truncate">
            {badge}
          </span>
        )}
      </div>

      {(subtitle || trend) && (
        <div className="flex items-center gap-2 mt-2 text-[11px] sm:text-xs text-[#78616C] min-w-0 truncate">
          {trend && (
            <span
              className={cn(
                'font-medium shrink-0',
                trend.isPositive ? 'text-emerald-600' : 'text-rose-600'
              )}
            >
              {trend.value}
            </span>
          )}
          {subtitle && <span className="truncate">{subtitle}</span>}
        </div>
      )}
    </GlassCard>
  );
};
