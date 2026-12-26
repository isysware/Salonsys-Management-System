import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface IconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  variant?: 'ghost' | 'glass' | 'solid';
  size?: 'sm' | 'md' | 'lg';
  badge?: string | number;
}

export const IconButton: React.FC<IconButtonProps> = ({
  icon: Icon,
  label,
  variant = 'glass',
  size = 'md',
  badge,
  className,
  ...props
}) => {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn(
        'relative inline-flex items-center justify-center transition-all duration-150 cursor-pointer rounded-xl',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9D2558] focus-visible:ring-offset-1',
        size === 'sm' && 'w-8 h-8 p-1.5',
        size === 'md' && 'w-9 h-9 p-2',
        size === 'lg' && 'w-10 h-10 p-2.5',
        variant === 'glass' &&
          'bg-white/80 hover:bg-white text-[#55424E] hover:text-[#9D2558] border border-white/80 shadow-2xs hover:shadow-xs',
        variant === 'ghost' &&
          'bg-transparent hover:bg-[#FDF2F5] text-[#55424E] hover:text-[#9D2558]',
        variant === 'solid' &&
          'bg-[#B82E69] text-white hover:bg-[#851C47] shadow-xs',
        className
      )}
      {...props}
    >
      <Icon className="w-full h-full" strokeWidth={1.8} />
      {badge !== undefined && (
        <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#B82E69] text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
          {badge}
        </span>
      )}
    </button>
  );
};
