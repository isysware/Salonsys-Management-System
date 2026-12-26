import React from 'react';
import { Clock } from 'lucide-react';

interface DeferredStepBannerProps {
  title: string;
  description: string;
  phaseLabel?: string;
}

export const DeferredStepBanner: React.FC<DeferredStepBannerProps> = ({
  title,
  description,
  phaseLabel = 'Pending Backend Integration',
}) => {
  return (
    <div className="mb-5 p-4 rounded-2xl bg-amber-50/90 border border-amber-200/80 flex items-start gap-3">
      <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
        <Clock className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-xs font-bold text-amber-950">{title}</h3>
          <span className="px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-900 text-[10px] font-semibold">
            {phaseLabel}
          </span>
        </div>
        <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">{description}</p>
      </div>
    </div>
  );
};
