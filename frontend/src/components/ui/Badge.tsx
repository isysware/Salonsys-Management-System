import * as React from 'react';
import { cn } from '../../lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'velvet';
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'default',
  ...props
}) => {
  const variantStyles = {
    default: 'bg-[#9D2558] text-white hover:bg-[#851C47] border-transparent',
    velvet: 'bg-[#FDF2F5] text-[#9D2558] border-[#9D2558]/20 font-semibold',
    secondary: 'bg-slate-100 text-slate-900 hover:bg-slate-200/80 border-transparent',
    destructive: 'bg-rose-50 text-rose-700 border-rose-200',
    outline: 'text-slate-950 border-slate-200',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
  };

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
        variantStyles[variant],
        className
      )}
      {...props}
    />
  );
};
