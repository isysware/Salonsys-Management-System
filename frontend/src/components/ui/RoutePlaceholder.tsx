import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, ArrowLeft, Layers, ShieldAlert, Sparkles } from 'lucide-react';
import { GlassCard } from './GlassCard';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';
import { PageContainer } from './PageContainer';

export interface RoutePlaceholderProps {
  moduleTitle: string;
  moduleGroup: string;
  description: string;
  batchTarget?: string;
  featuresIncluded?: string[];
}

export const RoutePlaceholder: React.FC<RoutePlaceholderProps> = ({
  moduleTitle,
  moduleGroup,
  description,
  batchTarget = 'Scheduled for Next Implementation Batch',
  featuresIncluded = [],
}) => {
  const navigate = useNavigate();

  return (
    <PageContainer>
      <div className="max-w-4xl mx-auto py-8">
        <GlassCard className="p-8 sm:p-12 relative overflow-hidden">
          {/* Subtle Accent Glow */}
          <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#B82E69]/10 blur-3xl pointer-events-none" />

          {/* Header & Status Indicator */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200/80">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-bold tracking-wider uppercase px-2.5 py-1 rounded-full bg-[#FDF2F5] text-[#B82E69] border border-[#FCE8EC]">
                  {moduleGroup}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  <Clock className="w-3.5 h-3.5" />
                  {batchTarget}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18191B]">
                {moduleTitle}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <SecondaryButton
                variant="outline"
                icon={ArrowLeft}
                onClick={() => navigate('/dashboard')}
              >
                Dashboard
              </SecondaryButton>
            </div>
          </div>

          {/* Body Content */}
          <div className="py-6 space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-[#18191B] uppercase tracking-wider mb-2">
                Module Purpose & Scope
              </h3>
              <p className="text-sm sm:text-base text-[#55424E] leading-relaxed">
                {description}
              </p>
            </div>

            {featuresIncluded.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-[#18191B] uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#B82E69]" />
                  Planned Commercial Capabilities in this Module
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {featuresIncluded.map((feat, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 p-3 rounded-xl bg-white/60 border border-white/80 shadow-2xs text-xs sm:text-sm text-[#23151D]"
                    >
                      <Sparkles className="w-4 h-4 text-[#B82E69] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Scope Limitation Banner */}
            <div className="p-4 rounded-2xl bg-[#FDF2F5] border border-[#FCE8EC] flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#B82E69] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-[13px] text-[#55424E] leading-relaxed">
                <strong className="text-[#18191B] block font-semibold mb-0.5">
                  Strict Architectural Scoping:
                </strong>
                The navigation route is fully registered and wired into the Platform Portal shell. Business logic, ledger postings, and transactional mutations are scheduled for their respective batch sequence to ensure deterministic state and 100% calculation integrity.
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-6 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#78616C]">
              SalonSys SaaS Platform Portal · iSysware Master Admin
            </span>
            <PrimaryButton onClick={() => navigate('/dashboard')}>
              Return to Executive Dashboard
            </PrimaryButton>
          </div>
        </GlassCard>
      </div>
    </PageContainer>
  );
};
