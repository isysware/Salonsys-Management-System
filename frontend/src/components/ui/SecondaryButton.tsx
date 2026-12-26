import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface SecondaryButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: LucideIcon;
  iconPosition?: 'left' | 'right';
  variant?: 'blush' | 'outline';
}

export const SecondaryButton: React.FC<SecondaryButtonProps> = ({
  children,
  className,
  icon: Icon,
  iconPosition = 'left',
  variant = 'blush',
  disabled,
  ...props
}) => {
  return (
    <button
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all duration-150 cursor-pointer',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9D2558] focus-visible:ring-offset-2',
        variant === 'blush' && [
          'bg-[#FCE8EC] text-[#9D2558] hover:bg-[#FAD9E1] active:bg-[#F7C6D2]',
          'shadow-2xs hover:shadow-xs',
        ],
        variant === 'outline' && [
          'border border-[#F1DEE3] bg-white/80 text-[#23151D] hover:bg-[#FDF2F4] hover:text-[#9D2558] hover:border-[#E8CAD2]',
          'shadow-2xs',
        ],
        className
      )}
      {...props}
    >
      {Icon && iconPosition === 'left' && <Icon className="w-4 h-4 shrink-0" />}
      <span>{children}</span>
      {Icon && iconPosition === 'right' && <Icon className="w-4 h-4 shrink-0" />}
    </button>
  );
};
