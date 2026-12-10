import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface VelvetStatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  badge?: string;
  badgeVariant?: 'subtle' | 'warning' | 'emerald' | 'amber';
  icon: LucideIcon;
  gradient?: 'rose' | 'wine' | 'deep' | 'plum';
  className?: string;
  onClick?: () => void;
}

export const VelvetStatCard: React.FC<VelvetStatCardProps> = ({
  title,
  value,
  subtitle,
  badge,
  badgeVariant = 'subtle',
  icon: Icon,
  gradient = 'rose',
  className,
  onClick,
}) => {
  const gradients = {
    rose: 'bg-gradient-to-br from-[#B82E69] via-[#9B2A5A] to-[#801D48]',
    wine: 'bg-gradient-to-br from-[#9D2558] via-[#851C47] to-[#550C2C]',
    deep: 'bg-gradient-to-br from-[#A84B68] via-[#8F3B54] to-[#752B41]',
    plum: 'bg-gradient-to-br from-[#851C47] via-[#6F1339] to-[#450821]',
  };

  return (
    <div
      onClick={onClick}
      className={cn(
        'rounded-2xl p-4 sm:p-5 text-white border border-white/20 shadow-md relative overflow-hidden group select-none transition-all duration-300 min-w-0',
        'hover:shadow-lg hover:-translate-y-0.5',
        gradients[gradient],
        onClick && 'cursor-pointer',
        className
      )}
    >
      {/* Background Watermark Icon (Stroke outline, 15% opacity, smooth scale) */}
      <Icon
        className="absolute -right-3 -bottom-3 w-24 h-24 opacity-15 text-white pointer-events-none transition-transform duration-500 group-hover:scale-110"
        strokeWidth={1.2}
        aria-hidden="true"
      />

      {/* Top Row: Icon Container and Optional Badge */}
      <div className="flex items-center justify-between mb-3 relative z-10 gap-2 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/25 shadow-xs shrink-0">
          <Icon className="w-4 h-4 text-white" strokeWidth={2} />
        </div>

        {badge && (
          <span
            className={cn(
              'text-[10px] sm:text-[11px] font-semibold tracking-wide uppercase px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full backdrop-blur-md border truncate shrink-0',
              badgeVariant === 'subtle' && 'bg-white/20 text-white border-white/30',
              badgeVariant === 'amber' && 'bg-amber-400/25 text-amber-100 border-amber-300/40',
              badgeVariant === 'warning' && 'bg-rose-400/25 text-white border-rose-300/40',
              badgeVariant === 'emerald' && 'bg-emerald-400/25 text-emerald-100 border-emerald-300/40'
            )}
          >
            {badge}
          </span>
        )}
      </div>

      {/* Metric Value & Label */}
      <div className="relative z-10 min-w-0">
        <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-white tabular-nums leading-tight drop-shadow-xs truncate">
          {value}
        </div>
        <div className="text-xs sm:text-[13px] font-medium text-white/90 mt-1 truncate">{title}</div>
        {subtitle && (
          <div className="text-[11px] sm:text-xs text-white/70 mt-0.5 font-normal tracking-wide flex items-center gap-1.5 truncate">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
};
