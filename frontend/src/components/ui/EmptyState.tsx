import React from 'react';
import { LucideIcon, Sparkles } from 'lucide-react';
import { cn } from '../../lib/utils';
import { GlassCard } from './GlassCard';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = Sparkles,
  title,
  description,
  action,
  className,
}) => {
  return (
    <GlassCard className={cn('p-8 sm:p-12 text-center flex flex-col items-center justify-center', className)}>
      <div className="w-14 h-14 rounded-2xl bg-[#FDF2F5] border border-[#FCE8EC] flex items-center justify-center text-[#B82E69] mb-4 shadow-2xs">
        <Icon className="w-7 h-7" strokeWidth={1.5} />
      </div>
      <h3 className="text-base sm:text-lg font-bold text-[#18191B] tracking-tight">{title}</h3>
      <p className="text-xs sm:text-sm text-[#78616C] max-w-md mt-1.5 leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </GlassCard>
  );
};
