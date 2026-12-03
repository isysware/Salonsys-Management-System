import React from 'react';

export const RouteLoadingFallback: React.FC = () => {
  return (
    <div className="w-full min-h-[400px] flex flex-col items-center justify-center p-8 animate-fadeIn">
      <div className="relative w-10 h-10">
        <div className="absolute inset-0 rounded-full border-2 border-[#9D2558]/20" />
        <div className="absolute inset-0 rounded-full border-2 border-[#9D2558] border-t-transparent animate-spin" />
      </div>
      <p className="mt-3.5 text-xs font-medium text-slate-500 tracking-wide">
        Loading module...
      </p>
    </div>
  );
};
