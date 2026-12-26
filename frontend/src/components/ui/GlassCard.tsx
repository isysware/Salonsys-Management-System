import React from 'react';
import { cn } from '../../lib/utils';

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverEffect?: boolean;
  elevation?: 'flat' | 'lifted' | 'deep';
  glowBorder?: boolean;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  className,
  hoverEffect = false,
  elevation = 'lifted',
  glowBorder = false,
  children,
  ...props
}) => {
  return (
    <div
      className={cn(
        'rounded-[22px] sm:rounded-[24px] bg-white/75 backdrop-blur-2xl backdrop-saturate-150',
        'border border-white/90',
        elevation === 'lifted' && 'shadow-[0_10px_35px_rgba(35,21,29,0.035),inset_0_1.5px_2px_rgba(255,255,255,1)]',
        elevation === 'flat' && 'shadow-xs',
        elevation === 'deep' && 'shadow-[0_16px_45px_rgba(35,21,29,0.06),inset_0_1.5px_2px_rgba(255,255,255,1)]',
        hoverEffect &&
          'transition-all duration-300 ease-out hover:shadow-[0_18px_45px_rgba(184,46,105,0.08)] hover:border-white hover:-translate-y-0.5',
        glowBorder && 'ring-1 ring-[#B82E69]/15',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};
