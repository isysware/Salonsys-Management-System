import React from 'react';
import { cn } from '../../lib/utils';

export interface FilterPillProps {
  label: string;
  isActive: boolean;
  count?: number | string;
  onClick: () => void;
}

export const FilterPill: React.FC<FilterPillProps> = ({
  label,
  isActive,
  count,
  onClick,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9D2558] focus-visible:ring-offset-1',
        isActive
          ? 'bg-[#B82E69] text-white shadow-[0_2px_8px_rgba(184,46,105,0.25)]'
          : 'text-[#78616C] hover:text-[#18191B] hover:bg-[#FDF2F5]'
      )}
    >
      <span>{label}</span>
      {count !== undefined && (
        <span
          className={cn(
            'text-[10px] font-bold px-1.5 py-0.2 rounded-full',
            isActive ? 'bg-white/20 text-white' : 'bg-slate-200/60 text-[#78616C]'
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
};
