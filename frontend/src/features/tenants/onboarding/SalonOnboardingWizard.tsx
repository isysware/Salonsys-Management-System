import { paymentsApi, invoicesApi } from '../../../api/finance';
import { mapTenant, mapInvoice, type Dto } from '../../../api/liveModels';
/**
 * SalonSys SaaS Platform Portal — New Salon Onboarding Wizard (Batch 5B.1)
 * 
 * 6-Step interactive onboarding wizard for provisioning new salon tenant companies,
 * multi-location branch networks, administrative owner identity, and commercial SaaS contracts.
 * 
 * Features:
 * - Step 1: Salon Business Details (auto-slug, regex validation, duplicate check)
 * - Step 2: Primary Branch & Extra Locations (quota enforcement)
 * - Step 3: Owner & Administrative Login Identity (safe simulation disclaimer)
 * - Step 4: Commercial Contract & Overrides (plan catalogue, version snapshot, negotiated rates)
 * - Step 5: Live First Invoice Preview (reactively runs calculateFirstInvoiceBreakdown)
 * - Step 6: Confirmation & Batch 5B.2 Reservation Notice
 * - Live Draft Summary Sidebar on Desktop
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlatformStore } from '../../../store/PlatformStore';
import { tenantsApi, plansApi } from '../../../api/domain';
import { ApiError } from '../../../api/client';
import { uuidV4 } from '../../../lib/uuid';
import {
  selectActivePlansForNewSignups,
  selectEffectivePlanVersion,
} from '../../../domain/selectors';
import {
  OnboardingDraft,
  OnboardingDraftBusiness,
  OnboardingDraftBranch,
  OnboardingDraftOwner,
  OnboardingDraftCommercial,
  validateSlug,
  validateStep1,
  validateStep2,
  validateStep3,
  validateStep4,
} from '../../../domain/types/onboarding';
import { calculateFirstInvoiceBreakdown, FirstInvoiceBreakdown } from '../../../domain/calculations/firstInvoice';
import { formatPKR, parsePKRInput, addPaisa } from '../../../domain/calculations/money';
import { addDays, formatDisplayDate } from '../../../domain/calculations/dates';
import {
  PlanCode,
  BillingCycle,
  BillingAnchorType,
  PlanVersion,
  PaymentMethod,
  Tenant,
  Subscription,
  Invoice,
  Payment,
  PaymentAccount,
} from '../../../domain/types';
import {
  convertDraftToOnboardPayload,
  generateDefaultReceiptNumber,
  generateDefaultReferenceNumber,
  InitialPaymentMode,
  InitialPaymentFormState,
} from '../../../domain/calculations/onboardingAdapter';
import { selectTaxAndDiscountPolicy } from '../../../domain/selectors';
import {
  Building2,
  Store,
  User,
  Shield,
  FileText,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Plus,
  Trash2,
  AlertCircle,
  HelpCircle,
  Sparkles,
  Calendar,
  Lock,
  DollarSign,
  ChevronRight,
  RefreshCw,
  Info,
  Check,
  MapPin,
  Phone,
  Mail,
  ShieldCheck,
  CreditCard,
  Clock,
  AlertTriangle,
  ExternalLink,
  ShieldAlert,
  Receipt,
} from 'lucide-react';

const STEP_DEFINITIONS = [
  { step: 1, title: 'Business Details', subtitle: 'Salon entity & slug' },
  { step: 2, title: 'Branches', subtitle: 'Locations & capacity' },
  { step: 3, title: 'Owner Identity', subtitle: 'Admin credentials' },
  { step: 4, title: 'Plan & Contract', subtitle: 'Commercial terms' },
  { step: 5, title: 'First Invoice', subtitle: 'Live invoice preview' },
  { step: 6, title: 'Payment & Onboarding', subtitle: 'Payment & atomic post' },
];

export const SalonOnboardingWizard: React.FC = () => {
  const navigate = useNavigate();
  const { state, executeCommand } = usePlatformStore();
  const taxPolicy = selectTaxAndDiscountPolicy(state);
  const idempotencyKeyRef = React.useRef<string>(uuidV4());
  useEffect(() => {
    void plansApi.list().catch(() => { });
    void tenantsApi.list().catch(() => { });
  }, []);
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Active plans eligible for new signups (excludes archived plans)
  const activePlans = useMemo(() => selectActivePlansForNewSignups(state).filter((plan) => plan.currentVersion?.isPublished === true && plan.currentVersion.isActive), [state]);

  // Existing slugs for uniqueness checking (case-insensitive)
  const existingSlugs = useMemo(
    () => (state.tenants || []).map((t) => t.slug),
    [state.tenants]
  );

  // Wizard state
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [hasManuallyEditedSlug, setHasManuallyEditedSlug] = useState<boolean>(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showOverrideAccordion, setShowOverrideAccordion] = useState<boolean>(false);

  // Form State
  const [business, setBusiness] = useState<OnboardingDraftBusiness>({
    name: '',
    slug: '',
    phone: '',
    email: '',
    city: 'Karachi',
    address: '',
    notes: '',
  });

  const [branches, setBranches] = useState<OnboardingDraftBranch[]>([
    {
      id: 'branch-draft-1',
      name: '',
      address: '',
      city: 'Karachi',
      phone: '',
      isPrimary: true,
    },
  ]);

  const [owner, setOwner] = useState<OnboardingDraftOwner>({
    name: '',
    email: '',
    phone: '',
    city: 'Karachi',
    proposedUsername: '',
  });

  const [commercial, setCommercial] = useState<OnboardingDraftCommercial>({
    planCode: 'STANDARD',
    billingCycle: 'MONTHLY',
    billingAnchor: 'ANNIVERSARY',
    startDate: currentDate,
    issueDate: currentDate,
    dueDate: addDays(currentDate, 7),
    hasPriceOverride: false,
    setupFeeWaived: false,
  });

  // Step 6 Initial Payment & Posting State (Batch 5B.2)
  const [paymentMode, setPaymentMode] = useState<InitialPaymentMode>('CLEARED_FULL');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [customPaymentAmount, setCustomPaymentAmount] = useState<string>('');
  const [receiptNumber, setReceiptNumber] = useState<string>('');
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(currentDate);
  const [paymentNotes, setPaymentNotes] = useState<string>('');
  const [confirmSimulatedPosting, setConfirmSimulatedPosting] = useState<boolean>(true);

  // Submission & Atomic Result State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [onboardedResult, setOnboardedResult] = useState<{
    tenant: Tenant;
    subscription: Subscription;
    initialInvoice: Invoice;
    payment?: Payment;
    allocationAmountPaisa?: number;
  } | null>(null);

  React.useEffect(() => {
    if (!onboardedResult) return;
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;';
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }
    const colors = ['#9D2558', '#2563eb', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'];
    const pieces = Array.from({ length: 110 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 200,
      w: 6 + Math.random() * 6,
      h: 10 + Math.random() * 10,
      vx: (Math.random() - 0.5) * 4,
      vy: 3 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.vy += 0.05;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (now - start < 3200) raf = requestAnimationFrame(tick);
      else canvas.remove();
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); canvas.remove(); };
  }, [onboardedResult]);

  // Auto-select initial active payment account
  useEffect(() => {
    if (!selectedAccountId && state.accounts && state.accounts.length > 0) {
      const activeAccount = state.accounts.find((a) => a.isActive);
      if (activeAccount) {
        setSelectedAccountId(activeAccount.id);
      }
    }
  }, [state.accounts, selectedAccountId]);

  // Helper to scroll to top of scrollable container
  const scrollToTop = () => {
    const mainEl = document.querySelector('main');
    if (mainEl) {
      mainEl.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Effective plan version for the selected planCode
  const effectivePlanVersion: PlanVersion | undefined = useMemo(() => {
    return selectEffectivePlanVersion(state, commercial.planCode, currentDate);
  }, [state, commercial.planCode, currentDate]);

  // Synchronize slug when business name changes (if user hasn't explicitly edited the slug)
  const handleNameChange = (name: string) => {
    setBusiness((prev) => {
      const updated = { ...prev, name };
      if (!hasManuallyEditedSlug) {
        const generatedSlug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        updated.slug = generatedSlug;
      }
      return updated;
    });
    if (errors.name) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy.name;
        return copy;
      });
    }
  };

  const handleSlugChange = (rawSlug: string) => {
    setHasManuallyEditedSlug(true);
    const cleaned = rawSlug.toLowerCase().replace(/[^a-z0-9-]/g, '');
    setBusiness((prev) => ({ ...prev, slug: cleaned }));
    if (errors.slug) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy.slug;
        return copy;
      });
    }
  };

  // Branch management
  const handleAddBranch = () => {
    const nextIdx = branches.length + 1;
    setBranches((prev) => [
      ...prev,
      {
        id: `branch-draft-${nextIdx}`,
        name: `${business.name || 'Salon'} — Branch ${nextIdx}`,
        address: '',
        city: business.city || 'Karachi',
        phone: business.phone || '',
        isPrimary: false,
      },
    ]);
  };

  const handleRemoveBranch = (id: string) => {
    setBranches((prev) => prev.filter((b) => b.id !== id));
  };

  const handleUpdateBranch = (id: string, updates: Partial<OnboardingDraftBranch>) => {
    setBranches((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updates } : b))
    );
  };

  // Auto-fill branch and owner defaults when Step 1 is populated
  useEffect(() => {
    if (business.name && !branches[0].name) {
      setBranches((prev) => [
        {
          ...prev[0],
          name: `${business.name} (Main Branch)`,
          city: business.city || 'Karachi',
          phone: business.phone || '',
        },
        ...prev.slice(1),
      ]);
    }
  }, [business.name, business.city, business.phone]);

  // Live First Invoice Calculation
  const firstInvoiceBreakdown: FirstInvoiceBreakdown | null = useMemo(() => {
    if (!effectivePlanVersion) return null;

    try {
      const extraBranchesCount = Math.max(0, branches.length - effectivePlanVersion.includedBranches);

      const customProrationEnd =
        commercial.billingAnchor === 'CUSTOM_FIRST_PERIOD' ? commercial.customPeriodEnd : undefined;

      return calculateFirstInvoiceBreakdown({
        tenantId: 'onboarding-draft-preview',
        tenantName: business.name || 'New Salon Client',
        planCode: commercial.planCode,
        planVersion: effectivePlanVersion,
        billingCycle: commercial.billingCycle,
        billingAnchor: commercial.billingAnchor,
        startDate: commercial.startDate,
        periodEnd: customProrationEnd,
        issueDate: commercial.issueDate,
        dueDate: commercial.dueDate,
        // Overrides
        negotiatedMonthlyPricePaisa: commercial.negotiatedMonthlyPricePaisa,
        annualContractPricePaisa: commercial.annualContractPricePaisa,
        agreedSetupFeePaisa: commercial.agreedSetupFeePaisa,
        setupFeeWaived: commercial.setupFeeWaived,
        setupDiscountPaisa: commercial.setupDiscountPaisa,
        setupDiscountReason: commercial.setupDiscountReason,
        subscriptionDiscountPaisa: commercial.subscriptionDiscountPaisa,
        subscriptionDiscountReason: commercial.subscriptionDiscountReason,
        extraBranchesCount,
        extraBranchUnitPricePaisa: commercial.extraBranchUnitPricePaisa,
        // Tax policy sourced from live SystemSettings (never hardcoded)
        taxRatePercent: taxPolicy.defaultTaxRatePercent,
        isTaxInclusive: taxPolicy.isTaxInclusiveDefault,
        taxPolicyName: taxPolicy.taxLabel,
      });
    } catch (err) {
      console.error('Invoice calculation error in wizard preview:', err);
      return null;
    }
  }, [business.name, commercial, branches.length, effectivePlanVersion, taxPolicy]);

  // Parsed amount in paisa
  const parsedPaymentAmountPaisa: number = useMemo(() => {
    if (paymentMode === 'UNPAID') return 0;
    if (paymentMode === 'CLEARED_FULL') {
      return firstInvoiceBreakdown ? firstInvoiceBreakdown.grandTotalPaisa : 0;
    }
    if (!customPaymentAmount) return 0;
    try {
      const parsed = parsePKRInput(customPaymentAmount);
      return parsed ?? 0;
    } catch {
      return 0;
    }
  }, [paymentMode, customPaymentAmount, firstInvoiceBreakdown]);

  // Payment breakdown & SETUP_FIRST partial settlement preview
  const paymentBreakdown = useMemo(() => {
    if (!firstInvoiceBreakdown) return null;
    const totalDue = firstInvoiceBreakdown.grandTotalPaisa;
    const paid: number = paymentMode === 'CLEARED_FULL' ? totalDue : (parsedPaymentAmountPaisa || 0);
    const netSetup = firstInvoiceBreakdown.netSetupFeePaisa;
    const netSubAndBranches = addPaisa(firstInvoiceBreakdown.netSubscriptionPaisa, firstInvoiceBreakdown.netExtraBranchesPaisa);

    const setupSettled = Math.min(paid, netSetup);
    const remainingAfterSetup = Math.max(0, paid - netSetup);
    const subSettled = Math.min(remainingAfterSetup, netSubAndBranches);
    const allocated = Math.min(paid, totalDue);
    const openBalance = Math.max(0, totalDue - allocated);
    const surplus = Math.max(0, paid - totalDue);

    return {
      totalDue,
      paid,
      setupSettled,
      subSettled,
      allocated,
      openBalance,
      surplus,
    };
  }, [firstInvoiceBreakdown, paymentMode, parsedPaymentAmountPaisa]);

  // Auto-populate default receipt and reference when entering Step 6
  useEffect(() => {
    if (currentStep === 6 && business.slug) {
      if (!receiptNumber) {
        setReceiptNumber(generateDefaultReceiptNumber(business.slug, paymentDate || currentDate));
      }
      if (!referenceNumber) {
        setReferenceNumber(generateDefaultReferenceNumber(business.slug, paymentMethod));
      }
      if (!customPaymentAmount && firstInvoiceBreakdown) {
        setCustomPaymentAmount((firstInvoiceBreakdown.grandTotalPaisa / 100).toString());
      }
    }
  }, [currentStep, business.slug, paymentDate, paymentMethod, firstInvoiceBreakdown, receiptNumber, referenceNumber, customPaymentAmount, currentDate]);

  // Current full draft model
  const draft: OnboardingDraft = useMemo(() => ({
    id: `draft-${business.slug || 'new'}`,
    currentStep,
    business,
    branches,
    owner,
    commercial,
    cachedBreakdown: firstInvoiceBreakdown || undefined,
    createdAt: currentDate,
    updatedAt: currentDate,
  }), [business, branches, owner, commercial, firstInvoiceBreakdown, currentStep, currentDate]);

  // Step Validation & Navigation
  const validateCurrentStep = (): boolean => {
    let stepErrors: Record<string, string> = {};

    if (currentStep === 1) {
      stepErrors = validateStep1(business, existingSlugs);
    } else if (currentStep === 2) {
      stepErrors = validateStep2(branches, commercial.planCode);
    } else if (currentStep === 3) {
      stepErrors = validateStep3(owner);
    } else if (currentStep === 4) {
      stepErrors = validateStep4(commercial, branches.length, effectivePlanVersion);
    }

    setErrors(stepErrors);
    return Object.keys(stepErrors).length === 0;
  };

  const handleNextStep = () => {
    if (validateCurrentStep()) {
      setCurrentStep((prev) => Math.min(prev + 1, 6));
      scrollToTop();
    }
  };

  const handlePreviousStep = () => {
    setErrors({});
    setCurrentStep((prev) => Math.max(prev - 1, 1));
    scrollToTop();
  };

  const handleStepClick = (targetStep: number) => {
    if (targetStep < currentStep) {
      setErrors({});
      setCurrentStep(targetStep);
      scrollToTop();
    } else if (targetStep === currentStep + 1 && validateCurrentStep()) {
      setCurrentStep(targetStep);
      scrollToTop();
    }
  };

  const handleFinalSubmit = async () => {
    setSubmitError(null);

    if (!effectivePlanVersion) {
      setSubmitError('Unable to resolve active plan version for contract.');
      return;
    }

    const paymentFormState: InitialPaymentFormState = {
      mode: paymentMode,
      accountId: selectedAccountId,
      method: paymentMethod,
      amountPaisa: paymentMode === 'CLEARED_FULL'
        ? (firstInvoiceBreakdown?.grandTotalPaisa || 0)
        : parsedPaymentAmountPaisa,
      receiptNumber: receiptNumber.trim(),
      referenceNumber: referenceNumber.trim(),
      paymentDate: paymentDate || currentDate,
      notes: paymentNotes,
    };

    const conversion = convertDraftToOnboardPayload({
      draft,
      planVersion: effectivePlanVersion,
      paymentForm: paymentFormState,
      existingState: state,
      currentDate,
      actor: 'Super Administrator',
    });

    if (!conversion.isValid) {
      setErrors(conversion.errors);
      setSubmitError(
        Object.values(conversion.errors)[0] || 'Please resolve validation errors before submitting.'
      );
      scrollToTop();
      return;
    }

    setIsSubmitting(true);
    try {
      const source = conversion.payload!;
      const t = source.tenant;
      const sub = source.subscription;
      const result = await tenantsApi.onboard({
        name: t.name, slug: t.slug, timezone: t.timezone,
        owner: { name: t.owner.name, email: t.owner.email, phone: t.owner.phone, city: t.owner.city },
        branches: t.branches.map(({ name, isPrimary, address, city, phone }) => ({ name, isPrimary, address, city, phone })),
        planCode: sub.planCode, planVersionId: sub.planVersionId, billingCycle: sub.billingCycle,
        billingAnchorType: sub.billingAnchorType, startDate: sub.currentPeriodStart, periodEnd: sub.currentPeriodEnd,
        agreedMonthlyPaisa: sub.contractMonthlyPaisa, agreedSetupFeePaisa: t.agreedSetupFeePaisa,
        extraBranchPricePaisa: t.extraBranchPricePaisa, discountPaisa: source.initialInvoice.subscriptionDiscountPaisa,
      }, idempotencyKeyRef.current) as Dto;
      let payment: Payment | undefined;
      if (source.initialPayment) {
        const p = source.initialPayment.payment;
        try {
          const posted = await paymentsApi.record({
            tenantId: result.tenant.id, accountId: p.accountId,
            amountPaisa: p.amountPaisa, paymentDate: p.paymentDate, method: p.method, referenceNumber: p.referenceNumber,
            status: p.status, isAdvanceDeposit: p.isAdvanceDeposit,
            allocations: p.status === 'CLEARED' ? [{ invoiceId: result.initialInvoice.id, amountPaisa: Math.min(p.amountPaisa, result.initialInvoice.outstandingPaisa) }] : undefined,
          }, idempotencyKeyRef.current + '-payment') as { payment: Payment };
          payment = posted.payment;
        } catch (error) {
          throw new Error('Salon and invoice were saved, but payment failed. Retry this submission to resume without duplicating the salon. ' + (error instanceof Error ? error.message : ''));
        }
      }
      setOnboardedResult({
        tenant: mapTenant(await tenantsApi.get(result.tenant.id) as Dto),
        subscription: result.subscription,
        initialInvoice: mapInvoice(await invoicesApi.get(result.initialInvoice.id)), payment,
        allocationAmountPaisa: source.initialPayment?.allocationAmountPaisa,
      });
      scrollToTop();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to onboard salon tenant.');
      scrollToTop();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetWizard = () => {
    idempotencyKeyRef.current = uuidV4();
    setOnboardedResult(null);
    setSubmitError(null);
    setCurrentStep(1);
    setBusiness({
      name: '',
      slug: '',
      phone: '',
      email: '',
      city: 'Karachi',
      address: '',
      notes: '',
    });
    setBranches([
      {
        id: 'branch-draft-1',
        name: '',
        address: '',
        city: 'Karachi',
        phone: '',
        isPrimary: true,
      },
    ]);
    setOwner({
      name: '',
      email: '',
      phone: '',
      city: 'Karachi',
      proposedUsername: '',
    });
    setCommercial({
      planCode: 'STANDARD',
      billingCycle: 'MONTHLY',
      billingAnchor: 'ANNIVERSARY',
      startDate: currentDate,
      issueDate: currentDate,
      dueDate: addDays(currentDate, 7),
      hasPriceOverride: false,
      setupFeeWaived: false,
    });
    setPaymentMode('CLEARED_FULL');
    setCustomPaymentAmount('');
    setReceiptNumber('');
    setReferenceNumber('');
    scrollToTop();
  };

  // Plan selection
  const handleSelectPlan = (code: PlanCode) => {
    setCommercial((prev) => ({
      ...prev,
      planCode: code,
      // Clear plan-specific overrides on plan change
      negotiatedMonthlyPricePaisa: undefined,
      annualContractPricePaisa: undefined,
      agreedSetupFeePaisa: undefined,
      extraBranchUnitPricePaisa: undefined,
    }));
    if (errors.planCode) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy.planCode;
        return copy;
      });
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Top Header & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            onClick={() => navigate('/tenants')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#9D2558] transition-colors cursor-pointer group mb-1.5"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
            <span>Back to All Salons Directory</span>
          </button>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Onboard New Salon Client
            </h1>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FDF2F5] text-[#9D2558] border border-[#9D2558]/20">
              Draft Wizard
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            6-step validated onboarding workflow: business profile, branch quotas, owner access, commercial contract, and first invoice preview.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 self-start sm:self-auto bg-white/75 px-3 py-1.5 rounded-xl border border-slate-200">
          <Calendar className="w-3.5 h-3.5 text-[#9D2558]" />
          <span>Simulation Date: <strong className="font-mono text-slate-900">{currentDate}</strong></span>
        </div>
      </div>

      {/* 6-Step Stepper Header */}
      <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/65 backdrop-blur-2xl ring-1 ring-inset ring-white/80 shadow-[0_10px_32px_rgba(157,37,88,0.08)] border border-white/90 shadow-2xs">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
          {STEP_DEFINITIONS.map((def) => {
            const isCompleted = def.step < currentStep;
            const isCurrent = def.step === currentStep;

            return (
              <button
                key={def.step}
                type="button"
                onClick={() => handleStepClick(def.step)}
                disabled={def.step > currentStep + 1}
                className={`flex flex-col p-2.5 rounded-xl text-left transition-all ${isCurrent
                  ? 'bg-linear-to-r from-[#9D2558]/10 to-[#851C47]/5 border-2 border-[#9D2558] shadow-xs'
                  : isCompleted
                    ? 'bg-emerald-50/50 border border-emerald-200/60 hover:bg-emerald-50 cursor-pointer'
                    : 'bg-slate-50/50 border border-slate-200/50 opacity-60 cursor-not-allowed'
                  }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${isCurrent
                      ? 'bg-[#9D2558] text-white'
                      : isCompleted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                      }`}
                  >
                    {isCompleted ? <Check className="w-3 h-3" /> : def.step}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">Step {def.step}/6</span>
                </div>
                <span
                  className={`text-xs font-bold leading-tight ${isCurrent
                    ? 'text-[#9D2558]'
                    : isCompleted
                      ? 'text-emerald-900'
                      : 'text-slate-600'
                    }`}
                >
                  {def.title}
                </span>
                <span className="text-[10px] text-slate-400 truncate mt-0.5">
                  {def.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Form Content (Col 8) + Live Summary Panel (Col 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Step Form Container */}
        <div className="lg:col-span-8 space-y-6">
          <div className="p-6 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/65 backdrop-blur-2xl ring-1 ring-inset ring-white/80 shadow-[0_10px_32px_rgba(157,37,88,0.08)] border border-white/90 shadow-2xs space-y-6">
            {/* STEP 1: BUSINESS DETAILS */}
            {currentStep === 1 && (
              <div className="space-y-5">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Step 1: Salon Business Details</h2>
                    <p className="text-xs text-slate-500">
                      Configure legal entity name, operating brand, web identifier slug, and master contacts.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Salon Name */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Salon Business Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={business.name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      placeholder="e.g. Elegance Beauty Studio & Spa"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50/80 border text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 ${errors.name ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200 focus:border-[#9D2558]'
                        }`}
                    />
                    {errors.name && <p className="text-xs text-rose-600 mt-1">{errors.name}</p>}
                  </div>

                  {/* URL Slug & Availability */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-700">
                        Platform URL Slug <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[11px] text-slate-400">Lowercase alphanumeric and hyphens only</span>
                    </div>

                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-mono text-xs">
                        {import.meta.env.VITE_TENANT_BASE_DOMAIN || 'REPLACE_WITH_TENANT_BASE_DOMAIN'}/
                      </div>
                      <input
                        type="text"
                        value={business.slug}
                        onChange={(e) => handleSlugChange(e.target.value)}
                        placeholder="elegance-beauty-studio"
                        className={`w-full pl-26 pr-10 py-2.5 rounded-xl bg-slate-50/80 border font-mono text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 ${errors.slug ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200 focus:border-[#9D2558]'
                          }`}
                      />
                      {business.slug && (
                        <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none">
                          {validateSlug(business.slug, existingSlugs).isValid ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-rose-500" />
                          )}
                        </div>
                      )}
                    </div>
                    {errors.slug ? (
                      <p className="text-xs text-rose-600 mt-1">{errors.slug}</p>
                    ) : (
                      business.slug && (
                        <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
                          <Check className="w-3 h-3" /> Slug is available and conforms to format rules.
                        </p>
                      )
                    )}
                  </div>

                  {/* Phone & Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Business Phone <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                        <input
                          type="text"
                          value={business.phone}
                          onChange={(e) => {
                            setBusiness({ ...business, phone: e.target.value });
                            if (errors.phone) setErrors({ ...errors, phone: '' });
                          }}
                          placeholder="+92 300 1234567"
                          className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-50/80 border text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 ${errors.phone ? 'border-rose-400' : 'border-slate-200 focus:border-[#9D2558]'
                            }`}
                        />
                      </div>
                      {errors.phone && <p className="text-xs text-rose-600 mt-1">{errors.phone}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Business Email <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                        <input
                          type="email"
                          value={business.email}
                          onChange={(e) => {
                            setBusiness({ ...business, email: e.target.value });
                            if (errors.email) setErrors({ ...errors, email: '' });
                          }}
                          placeholder="info@elegancestudio.pk"
                          className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-50/80 border text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 ${errors.email ? 'border-rose-400' : 'border-slate-200 focus:border-[#9D2558]'
                            }`}
                        />
                      </div>
                      {errors.email && <p className="text-xs text-rose-600 mt-1">{errors.email}</p>}
                    </div>
                  </div>

                  {/* City & Address */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Operating City <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={business.city}
                        onChange={(e) => {
                          setBusiness({ ...business, city: e.target.value });
                          if (errors.city) setErrors({ ...errors, city: '' });
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50/80 border border-slate-200 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
                      >
                        <option value="Karachi">Karachi</option>
                        <option value="Lahore">Lahore</option>
                        <option value="Islamabad">Islamabad</option>
                        <option value="Rawalpindi">Rawalpindi</option>
                        <option value="Faisalabad">Faisalabad</option>
                        <option value="Multan">Multan</option>
                        <option value="Peshawar">Peshawar</option>
                      </select>
                      {errors.city && <p className="text-xs text-rose-600 mt-1">{errors.city}</p>}
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Principal Business Address
                      </label>
                      <input
                        type="text"
                        value={business.address}
                        onChange={(e) => setBusiness({ ...business, address: e.target.value })}
                        placeholder="Plot 12-C, 26th Street, DHA Phase 5"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/80 border border-slate-200 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
                      />
                    </div>
                  </div>

                  {/* Internal Notes */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Internal Administration Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={business.notes}
                      onChange={(e) => setBusiness({ ...business, notes: e.target.value })}
                      placeholder="e.g. Referred by Karachi Stylists Guild; requested express onboarding."
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50/80 border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: PRIMARY BRANCH & LOCATIONS */}
            {currentStep === 2 && (
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
                      <Store className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Step 2: Primary Branch & Locations</h2>
                      <p className="text-xs text-slate-500">
                        Define physical salon branch locations. Quota is governed by the selected SaaS plan.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddBranch}
                    className="px-3 py-1.5 rounded-xl bg-[#9D2558]/10 hover:bg-[#9D2558]/15 text-[#9D2558] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Branch</span>
                  </button>
                </div>

                {errors.branches && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errors.branches}</span>
                  </div>
                )}

                {/* Branches List */}
                <div className="space-y-4">
                  {branches.map((branch, index) => (
                    <div
                      key={branch.id}
                      className={`p-4 rounded-xl border ${branch.isPrimary
                        ? 'bg-linear-to-r from-white via-slate-50/50 to-white border-[#9D2558]/30 shadow-2xs'
                        : 'bg-slate-50/40 border-slate-200'
                        } space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-md bg-[#9D2558]/10 text-[#9D2558] font-bold text-xs flex items-center justify-center">
                            {index + 1}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {branch.isPrimary ? 'Primary Headquarters Branch' : `Additional Branch #${index + 1}`}
                          </span>
                          {branch.isPrimary && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Primary
                            </span>
                          )}
                        </div>

                        {!branch.isPrimary && (
                          <button
                            type="button"
                            onClick={() => handleRemoveBranch(branch.id)}
                            className="text-slate-400 hover:text-rose-600 p-1 rounded-md transition-colors cursor-pointer"
                            title="Remove Branch"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Branch Name <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={branch.name}
                            onChange={(e) => handleUpdateBranch(branch.id, { name: e.target.value })}
                            placeholder="e.g. DHA Phase 5 Flagship"
                            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
                          />
                          {errors[`branch_${index}_name`] && (
                            <p className="text-[11px] text-rose-600 mt-1">{errors[`branch_${index}_name`]}</p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Branch City <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={branch.city}
                            onChange={(e) => handleUpdateBranch(branch.id, { city: e.target.value })}
                            placeholder="e.g. Karachi"
                            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
                          />
                          {errors[`branch_${index}_city`] && (
                            <p className="text-[11px] text-rose-600 mt-1">{errors[`branch_${index}_city`]}</p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Physical Address <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={branch.address}
                            onChange={(e) => handleUpdateBranch(branch.id, { address: e.target.value })}
                            placeholder="e.g. 26th Commercial Street, DHA Phase 5"
                            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
                          />
                          {errors[`branch_${index}_address`] && (
                            <p className="text-[11px] text-rose-600 mt-1">{errors[`branch_${index}_address`]}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Quota guidance note */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-semibold text-slate-800">Branch Pricing & Quota Governance:</span>
                    <p className="text-[11px] text-slate-500">
                      Basic Plan includes strictly 1 branch. Standard Plan includes 1 branch and allows up to 5 (extra branches billed at PKR 1,500/mo each). Pro Plan includes 1 branch and allows up to 10 (extra branches billed at PKR 2,000/mo each).
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: OWNER & LOGIN IDENTITY */}
            {currentStep === 3 && (
              <div className="space-y-5">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Step 3: Salon Owner & Administrative Login</h2>
                    <p className="text-xs text-slate-500">
                      Configure the executive owner who holds legal responsibility and master tenant credentials.
                    </p>
                  </div>
                </div>

                {/* Disclaimer Callout */}
                <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/90 text-amber-900 text-xs flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold">Credential Provisioning Notice:</span>
                    <p className="text-[11px] text-amber-800">
                      The backend creates the owner account and secure activation handoff. Email/SMS delivery is not configured in this environment, so the returned handoff must be completed through the supported activation flow.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Owner Full Name */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Owner Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={owner.name}
                      onChange={(e) => {
                        setOwner({ ...owner, name: e.target.value });
                        if (errors.name) setErrors({ ...errors, name: '' });
                      }}
                      placeholder="e.g. Saima Tariq"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50/80 border text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 ${errors.name ? 'border-rose-400' : 'border-slate-200 focus:border-[#9D2558]'
                        }`}
                    />
                    {errors.name && <p className="text-xs text-rose-600 mt-1">{errors.name}</p>}
                  </div>

                  {/* Email & Phone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Owner Administrative Email <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="email"
                        value={owner.email}
                        onChange={(e) => {
                          setOwner({ ...owner, email: e.target.value });
                          if (errors.email) setErrors({ ...errors, email: '' });
                        }}
                        placeholder="saima@elegancestudio.pk"
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50/80 border text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 ${errors.email ? 'border-rose-400' : 'border-slate-200 focus:border-[#9D2558]'
                          }`}
                      />
                      {errors.email && <p className="text-xs text-rose-600 mt-1">{errors.email}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Owner Mobile Phone <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={owner.phone}
                        onChange={(e) => {
                          setOwner({ ...owner, phone: e.target.value });
                          if (errors.phone) setErrors({ ...errors, phone: '' });
                        }}
                        placeholder="+92 321 9876543"
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50/80 border text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 ${errors.phone ? 'border-rose-400' : 'border-slate-200 focus:border-[#9D2558]'
                          }`}
                      />
                      {errors.phone && <p className="text-xs text-rose-600 mt-1">{errors.phone}</p>}
                    </div>
                  </div>

                  {/* City & Proposed Username */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Owner Resident City
                      </label>
                      <input
                        type="text"
                        value={owner.city}
                        onChange={(e) => setOwner({ ...owner, city: e.target.value })}
                        placeholder="Karachi"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/80 border border-slate-200 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Proposed Username / Admin Identifier
                      </label>
                      <input
                        type="text"
                        value={owner.proposedUsername}
                        onChange={(e) => setOwner({ ...owner, proposedUsername: e.target.value })}
                        placeholder={business.slug ? `admin_${business.slug}` : 'admin_username'}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/80 border border-slate-200 font-mono text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: PLAN & COMMERCIAL CONTRACT */}
            {currentStep === 4 && (
              <div className="space-y-6">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Step 4: Plan Selection & Commercial Contract</h2>
                    <p className="text-xs text-slate-500">
                      Select commercial SaaS tier, billing cycle cadence, and record any authorized price overrides.
                    </p>
                  </div>
                </div>

                {errors.planCode && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errors.planCode}</span>
                  </div>
                )}

                {/* 3 Active Plan Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {activePlans.map((plan) => {
                    const ver = selectEffectivePlanVersion(state, plan.code, currentDate);
                    const isSelected = commercial.planCode === plan.code;
                    const isBasic = plan.code === 'BASIC';
                    const isPro = plan.code === 'PRO';

                    return (
                      <div
                        key={plan.id}
                        onClick={() => handleSelectPlan(plan.code)}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer relative ${isSelected
                          ? 'bg-linear-to-b from-[#9D2558]/5 to-white border-2 border-[#9D2558] shadow-sm'
                          : 'bg-white/70 border-slate-200 hover:border-slate-300 hover:bg-slate-50/40'
                          }`}
                      >
                        {isSelected && (
                          <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[#9D2558] text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </div>
                        )}

                        <div className="flex items-center gap-2 mb-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${isPro
                              ? 'bg-[#9D2558]/10 text-[#9D2558]'
                              : isBasic
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-purple-100 text-purple-800'
                              }`}
                          >
                            {plan.name}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            v{ver?.versionNumber || 1}.0
                          </span>
                        </div>

                        <div className="space-y-1 mb-3">
                          <div className="text-lg font-bold text-slate-900 tabular-nums">
                            {formatPKR(ver?.monthlyPricePaisa || plan.currentVersion.monthlyPricePaisa)}
                            <span className="text-xs font-normal text-slate-500">/mo</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Setup fee: {formatPKR(ver?.setupFeePaisa || plan.currentVersion.setupFeePaisa)}
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-600 space-y-1 border-t border-slate-100 pt-2.5">
                          <div className="flex items-center justify-between">
                            <span>Branches included:</span>
                            <strong className="text-slate-800">{ver?.includedBranches || 1}</strong>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Extra branch rate:</span>
                            <span className="text-slate-700">
                              {isBasic ? 'Not permitted' : `${formatPKR(ver?.extraBranchMonthlyPricePaisa || 0)}/mo`}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Billing Cycle & Anchor */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Billing Cycle Cadence
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCommercial({ ...commercial, billingCycle: 'MONTHLY' })}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${commercial.billingCycle === 'MONTHLY'
                          ? 'bg-[#9D2558] text-white border-[#9D2558] shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                      >
                        Monthly Billing
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommercial({ ...commercial, billingCycle: 'ANNUAL' })}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${commercial.billingCycle === 'ANNUAL'
                          ? 'bg-[#9D2558] text-white border-[#9D2558] shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                      >
                        Annual (12 Months)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Billing Anchor Alignment
                    </label>
                    <select
                      value={commercial.billingAnchor}
                      onChange={(e) =>
                        setCommercial({ ...commercial, billingAnchor: e.target.value as BillingAnchorType })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50/80 border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
                    >
                      <option value="ANNIVERSARY">Anniversary Date (Day of signup each month)</option>
                      <option value="CALENDAR_MONTH">Calendar Month (Align to 1st of each month)</option>
                      <option value="CUSTOM_FIRST_PERIOD">Custom First Period (Prorated custom coverage)</option>
                    </select>
                  </div>
                </div>

                {/* Start Date & Due Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Subscription Start Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={commercial.startDate}
                      onChange={(e) => setCommercial({ ...commercial, startDate: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      First Invoice Due Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={commercial.dueDate}
                      onChange={(e) => setCommercial({ ...commercial, dueDate: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 font-mono"
                    />
                  </div>
                </div>

                {commercial.billingAnchor === 'CUSTOM_FIRST_PERIOD' && (
                  <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-2">
                    <label className="block text-xs font-bold text-sky-900">
                      Custom First Period End Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={commercial.customPeriodEnd || ''}
                      onChange={(e) => setCommercial({ ...commercial, customPeriodEnd: e.target.value })}
                      className="w-full sm:w-60 px-3 py-2 rounded-xl bg-white border border-sky-300 text-xs text-slate-900 font-mono"
                    />
                    {errors.customPeriodEnd && (
                      <p className="text-xs text-rose-600">{errors.customPeriodEnd}</p>
                    )}
                    <p className="text-[11px] text-sky-700">
                      First invoice will calculate exact daily proration from {commercial.startDate} to {commercial.customPeriodEnd || 'selected end date'}.
                    </p>
                  </div>
                )}

                {/* Expandable Accordion: Negotiated Commercial Terms & Overrides */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowOverrideAccordion(!showOverrideAccordion)}
                    className="w-full p-3.5 bg-slate-50/70 hover:bg-slate-100/70 flex items-center justify-between text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#9D2558]" />
                      <span className="text-xs font-bold text-slate-800">
                        Negotiated Commercial Overrides & Discounts
                      </span>
                      {(commercial.setupFeeWaived ||
                        commercial.negotiatedMonthlyPricePaisa !== undefined ||
                        commercial.setupDiscountPaisa ||
                        commercial.subscriptionDiscountPaisa) && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#9D2558]/10 text-[#9D2558]">
                            Overrides Active
                          </span>
                        )}
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 text-slate-400 transition-transform ${showOverrideAccordion ? 'rotate-90' : ''
                        }`}
                    />
                  </button>

                  {showOverrideAccordion && (
                    <div className="p-4 bg-white space-y-4 border-t border-slate-200 text-xs">
                      {/* Setup Fee Waiver Checkbox */}
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={commercial.setupFeeWaived}
                          onChange={(e) =>
                            setCommercial({ ...commercial, setupFeeWaived: e.target.checked })
                          }
                          className="w-4 h-4 rounded text-[#9D2558] focus:ring-[#9D2558]"
                        />
                        <span className="font-semibold text-slate-800">
                          Waive 100% of Setup Fee (One-Time Onboarding Waiver)
                        </span>
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Negotiated Monthly Price */}
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Negotiated Monthly Fee (PKR)
                          </label>
                          <input
                            type="number"
                            min="0"
                            placeholder="e.g. 5000"
                            value={
                              commercial.negotiatedMonthlyPricePaisa !== undefined
                                ? commercial.negotiatedMonthlyPricePaisa / 100
                                : ''
                            }
                            onChange={(e) => {
                              const val = e.target.value === '' ? undefined : Math.round(Number(e.target.value) * 100);
                              setCommercial({ ...commercial, negotiatedMonthlyPricePaisa: val });
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 font-mono"
                          />
                        </div>

                        {/* Negotiated Setup Fee */}
                        {!commercial.setupFeeWaived && (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Negotiated Setup Fee (PKR)
                            </label>
                            <input
                              type="number"
                              min="0"
                              placeholder="e.g. 6000"
                              value={
                                commercial.agreedSetupFeePaisa !== undefined
                                  ? commercial.agreedSetupFeePaisa / 100
                                  : ''
                              }
                              onChange={(e) => {
                                const val = e.target.value === '' ? undefined : Math.round(Number(e.target.value) * 100);
                                setCommercial({ ...commercial, agreedSetupFeePaisa: val });
                              }}
                              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 font-mono"
                            />
                          </div>
                        )}

                        {/* Separate Setup Discount */}
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Setup Fee Discount (PKR)
                          </label>
                          <input
                            type="number"
                            min="0"
                            placeholder="e.g. 1000"
                            value={
                              commercial.setupDiscountPaisa !== undefined
                                ? commercial.setupDiscountPaisa / 100
                                : ''
                            }
                            onChange={(e) => {
                              const val = e.target.value === '' ? undefined : Math.round(Number(e.target.value) * 100);
                              setCommercial({ ...commercial, setupDiscountPaisa: val });
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 font-mono"
                          />
                          {errors.setupDiscountPaisa && (
                            <p className="text-[11px] text-rose-600 mt-1">{errors.setupDiscountPaisa}</p>
                          )}
                        </div>

                        {/* Separate Subscription Discount */}
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Subscription Discount (PKR)
                          </label>
                          <input
                            type="number"
                            min="0"
                            placeholder="e.g. 500"
                            value={
                              commercial.subscriptionDiscountPaisa !== undefined
                                ? commercial.subscriptionDiscountPaisa / 100
                                : ''
                            }
                            onChange={(e) => {
                              const val = e.target.value === '' ? undefined : Math.round(Number(e.target.value) * 100);
                              setCommercial({ ...commercial, subscriptionDiscountPaisa: val });
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 font-mono"
                          />
                          {errors.subscriptionDiscountPaisa && (
                            <p className="text-[11px] text-rose-600 mt-1">{errors.subscriptionDiscountPaisa}</p>
                          )}
                        </div>
                      </div>

                      {/* Override Justification */}
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Commercial Override Approval Reason
                        </label>
                        <input
                          type="text"
                          value={commercial.overrideReason || ''}
                          onChange={(e) => setCommercial({ ...commercial, overrideReason: e.target.value })}
                          placeholder="e.g. Approved by Sales Director: 3-branch multi-salon commercial incentive"
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 5: LIVE FIRST INVOICE PREVIEW */}
            {currentStep === 5 && (
              <div className="space-y-6">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Step 5: Live First Invoice Preview</h2>
                    <p className="text-xs text-slate-500">
                      Calculated using the canonical First Invoice engine. Verifies all line items before final submission.
                    </p>
                  </div>
                </div>

                {/* Non-committing Preview Notice */}
                <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200/90 text-sky-900 text-xs flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold">Interactive Preview Only:</span>
                    <p className="text-[11px] text-sky-800">
                      This calculation is deterministic and reactive. No invoice record or account ledger entry is posted to the database during this preview step.
                    </p>
                  </div>
                </div>

                {firstInvoiceBreakdown ? (
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] space-y-4">
                    {/* Invoice Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                      <div>
                        <div className="text-[11px] font-mono text-slate-400">PROPOSED FIRST INVOICE</div>
                        <div className="text-base font-bold text-slate-900">
                          {business.name || 'New Salon Client'}
                        </div>
                        <div className="text-xs text-slate-500 font-mono">/{business.slug || 'draft-slug'}</div>
                      </div>

                      <div className="text-left sm:text-right text-xs space-y-0.5">
                        <div className="text-slate-500">
                          Issue Date: <strong className="font-mono text-slate-900">{commercial.issueDate}</strong>
                        </div>
                        <div className="text-slate-500">
                          Due Date: <strong className="font-mono text-slate-900">{commercial.dueDate}</strong>
                        </div>
                        <div className="text-slate-500">
                          Plan: <strong className="text-[#9D2558]">{commercial.planCode} Tier</strong> ({commercial.billingCycle})
                        </div>
                      </div>
                    </div>

                    {/* Line Items Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-400 font-semibold uppercase text-[10px]">
                            <th className="py-2 px-3">Item Description</th>
                            <th className="py-2 px-3 text-center">Qty</th>
                            <th className="py-2 px-3 text-right">Standard Rate</th>
                            <th className="py-2 px-3 text-right">Discount</th>
                            <th className="py-2 px-3 text-right">Net Payable</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {firstInvoiceBreakdown.invoice.lines.map((line, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/50">
                              <td className="py-3 px-3">
                                <div className="font-bold text-slate-800">{line.description}</div>
                                <div className="text-[10px] text-slate-400 font-mono">{line.purpose}</div>
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-slate-600">
                                {line.quantity}
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-slate-700">
                                {formatPKR(line.unitPricePaisa)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-slate-500">
                                {line.discountPaisa ? `-${formatPKR(line.discountPaisa)}` : '—'}
                              </td>
                              <td className="py-3 px-3 text-right font-bold font-mono text-slate-900">
                                {formatPKR(line.subtotalPaisa)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Breakdown Summary */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Net One-Time Setup & Onboarding Fee:</span>
                        <strong className="font-mono text-slate-800">
                          {formatPKR(firstInvoiceBreakdown.netSetupFeePaisa)}
                        </strong>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Net Subscription Period Charge:</span>
                        <strong className="font-mono text-slate-800">
                          {formatPKR(firstInvoiceBreakdown.netSubscriptionPaisa)}
                        </strong>
                      </div>
                      {firstInvoiceBreakdown.netExtraBranchesPaisa > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Net Extra Branches Charge:</span>
                          <strong className="font-mono text-slate-800">
                            {formatPKR(firstInvoiceBreakdown.netExtraBranchesPaisa)}
                          </strong>
                        </div>
                      )}
                      <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-200">
                        <span>Total First Invoice Due:</span>
                        <span className="font-mono text-lg text-[#9D2558] tabular-nums">
                          {formatPKR(firstInvoiceBreakdown.grandTotalPaisa)}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center text-slate-400 text-xs">
                    Please ensure Steps 1–4 are configured to view the first invoice breakdown.
                  </div>
                )}
              </div>
            )}

            {/* STEP 6: INITIAL PAYMENT & ATOMIC ONBOARDING (BATCH 5B.2) */}
            {currentStep === 6 && (
              <div className="space-y-6">
                {onboardedResult ? (
                  /* ========================================================= */
                  /* SUCCESS RECEIPT VIEW (ATOMIC POSTING COMPLETED)           */
                  /* ========================================================= */
                  <div className="p-6 sm:p-8 rounded-3xl bg-linear-to-br from-white/95 via-white/85 to-[#9D2558]/5 border border-white/90 shadow-xl space-y-6 animate-in fade-in zoom-in-95 duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
                      <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-linear-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25">
                          <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                              Salon Onboarded Successfully!
                            </h2>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              ATOMIC POSTED
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Tenant, branch network, SaaS subscription, and initial invoice were persisted by the SaaS backend.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => navigate(`/tenants/${onboardedResult.tenant.id}`)}
                          className="px-4 py-2.5 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white text-xs font-bold inline-flex items-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer"
                        >
                          <span>View Salon Profile</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Summary Specification Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {/* 1. Salon Identity */}
                      <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_6px_18px_rgba(24,25,27,0.04)] space-y-2">
                        <div className="flex items-center gap-2 text-slate-400">
                          <Store className="w-4 h-4 text-[#9D2558]" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">Salon Entity</span>
                        </div>
                        <div className="text-sm font-bold text-slate-900">{onboardedResult.tenant.name}</div>
                        <div className="text-xs font-mono text-slate-500">Business ID: {onboardedResult.tenant.publicId ? `TEN-${onboardedResult.tenant.publicId}` : 'Pending assignment'}</div>
                        <div className="text-xs text-slate-600">{import.meta.env.VITE_TENANT_BASE_DOMAIN || 'REPLACE_WITH_TENANT_BASE_DOMAIN'}/{onboardedResult.tenant.slug}</div>
                        <div className="text-[11px] text-slate-500">
                          {onboardedResult.tenant.branchesCount} location(s) ({onboardedResult.tenant.branches[0]?.name})
                        </div>
                      </div>

                      {/* 2. Contract Plan */}
                      <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_6px_18px_rgba(24,25,27,0.04)] space-y-2">
                        <div className="flex items-center gap-2 text-slate-400">
                          <ShieldCheck className="w-4 h-4 text-[#9D2558]" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">SaaS Agreement</span>
                        </div>
                        <div className="text-sm font-bold text-[#9D2558]">
                          {onboardedResult.tenant.contractPlanCode} Tier (v{effectivePlanVersion?.versionNumber || '1.0'})
                        </div>
                        <div className="text-xs text-slate-600">
                          Cycle: <span className="font-semibold uppercase">{onboardedResult.subscription.billingCycle}</span>
                        </div>
                        <div className="text-xs text-slate-600">
                          Coverage: {onboardedResult.subscription.currentPeriodStart} to {onboardedResult.subscription.currentPeriodEnd}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          Run-rate: {formatPKR(onboardedResult.subscription.contractMonthlyPaisa)}/mo
                        </div>
                      </div>

                      {/* 3. First Invoice */}
                      <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_6px_18px_rgba(24,25,27,0.04)] space-y-2">
                        <div className="flex items-center gap-2 text-slate-400">
                          <Receipt className="w-4 h-4 text-[#9D2558]" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">First Invoice</span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 font-mono">
                          {onboardedResult.initialInvoice.invoiceNumber}
                        </div>
                        <div className="text-xs text-slate-600">
                          Total Due: <strong className="text-slate-900 font-mono">{formatPKR(onboardedResult.initialInvoice.totalPaisa)}</strong>
                        </div>
                        <div className="text-xs text-slate-600">
                          Invoice Status: <span className="font-bold uppercase text-slate-900">{onboardedResult.initialInvoice.status}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Due Date: {onboardedResult.initialInvoice.dueDate}
                        </div>
                      </div>

                      {/* 4. Payment Execution */}
                      <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_6px_18px_rgba(24,25,27,0.04)] space-y-2 sm:col-span-2">
                        <div className="flex items-center gap-2 text-slate-400">
                          <CreditCard className="w-4 h-4 text-[#9D2558]" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">Initial Payment & Settlement</span>
                        </div>

                        {onboardedResult.payment ? (
                          <div className="space-y-1.5 text-xs text-slate-700">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">Receipt:</span>
                              <span className="font-mono text-slate-900">{onboardedResult.payment.receiptNumber}</span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                                {onboardedResult.payment.status}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-4 text-slate-600">
                              <span>Amount Paid: <strong className="font-mono text-slate-900">{formatPKR(onboardedResult.payment.amountPaisa)}</strong></span>
                              <span>Method: <strong className="font-mono">{onboardedResult.payment.method}</strong></span>
                              <span>Reference: <strong className="font-mono">{onboardedResult.payment.referenceNumber}</strong></span>
                            </div>
                            <div className="text-slate-500 text-[11px]">
                              Settled Setup Fee: <strong className="font-mono">{formatPKR(onboardedResult.initialInvoice.setupFeeSettledPaisa || 0)}</strong> · Settled Subscription: <strong className="font-mono">{formatPKR(onboardedResult.initialInvoice.subscriptionSettledPaisa || 0)}</strong>
                            </div>
                            <div className="text-slate-800 font-semibold pt-1">
                              Remaining Open Balance (AR): <span className="font-mono text-[#9D2558]">{formatPKR(onboardedResult.initialInvoice.outstandingPaisa)}</span>
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-slate-600 space-y-1">
                            <div className="font-semibold text-slate-900">Issued Unpaid (Option A)</div>
                            <p className="text-[11px] text-slate-500">
                              No initial payment collected. The full invoice balance of <strong className="font-mono text-slate-800">{formatPKR(onboardedResult.initialInvoice.totalPaisa)}</strong> is tracked in Accounts Receivable.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* 5. Proposed Owner Login */}
                      <div className="p-4 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_6px_18px_rgba(24,25,27,0.04)] space-y-2">
                        <div className="flex items-center gap-2 text-slate-400">
                          <User className="w-4 h-4 text-[#9D2558]" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">Proposed Admin Account</span>
                        </div>
                        <div className="text-xs text-slate-700">
                          Username: <strong className="font-mono text-slate-900">{owner.proposedUsername || `admin_${business.slug}`}</strong>
                        </div>
                        <div className="text-xs text-slate-600">{owner.name} ({owner.email})</div>
                        <p className="text-[10px] text-slate-400 italic leading-tight pt-1">
                          Backend owner account. Complete activation through the secure owner handoff; credentials are not displayed in this portal.
                        </p>
                      </div>
                    </div>

                    {/* Bottom Action Dock */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={handleResetWizard}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                      >
                        Onboard Another Salon
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate('/tenants')}
                          className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                        >
                          All Salons Directory
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/tenants/${onboardedResult.tenant.id}`)}
                          className="px-5 py-2.5 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                        >
                          <span>Open Salon Profile</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* ========================================================= */
                  /* STEP 6 SUBMISSION & INITIAL PAYMENT FORM                  */
                  /* ========================================================= */
                  <div className="space-y-6">
                    <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                      <div className="w-10 h-10 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
                        <DollarSign className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-slate-900">Step 6: Initial Payment & Final Onboarding</h2>
                        <p className="text-xs text-slate-500">
                          Review commercial contract terms, select initial payment mode, and submit atomic onboarding transaction.
                        </p>
                      </div>
                    </div>

                    {/* Error Alert Banner if submission or validation failed */}
                    {submitError && (
                      <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1 animate-in fade-in duration-200">
                        <div className="flex items-center gap-2 font-bold">
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>Onboarding Submission Rejected</span>
                        </div>
                        <p className="text-rose-700 leading-relaxed pl-6">{submitError}</p>
                      </div>
                    )}

                    {/* 1. Contract Summary Review Card */}
                    <div className="p-5 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] space-y-4 text-xs">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <span className="font-bold text-slate-900 text-sm">Contract Terms & First Invoice Review</span>
                        <button
                          type="button"
                          onClick={() => setCurrentStep(5)}
                          className="text-xs font-semibold text-[#9D2558] hover:underline cursor-pointer"
                        >
                          Inspect Line Items →
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="space-y-1">
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">Salon Entity</span>
                          <div className="font-bold text-slate-900">{business.name || '—'}</div>
                          <div className="font-mono text-slate-500">{import.meta.env.VITE_TENANT_BASE_DOMAIN || 'REPLACE_WITH_TENANT_BASE_DOMAIN'}/{business.slug}</div>
                          <div className="text-slate-600">{business.city} · {business.phone}</div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">Locations ({branches.length})</span>
                          <div className="font-bold text-slate-900">{branches[0]?.name || 'Primary'}</div>
                          <div className="text-slate-600">{branches[0]?.city}</div>
                          {branches.length > 1 && (
                            <div className="text-[#9D2558] font-semibold text-[11px]">
                              + {branches.length - 1} additional branch(es)
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">Commercial Plan</span>
                          <div className="font-bold text-[#9D2558]">
                            {commercial.planCode} Tier ({commercial.billingCycle})
                          </div>
                          <div className="text-slate-600">Coverage Start: {commercial.startDate}</div>
                          {commercial.setupFeeWaived && (
                            <div className="text-emerald-700 font-semibold text-[11px]">✓ Setup Fee Waived</div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">First Invoice Total</span>
                          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                            {firstInvoiceBreakdown ? formatPKR(firstInvoiceBreakdown.grandTotalPaisa) : '—'}
                          </div>
                          <div className="text-[11px] text-slate-500">Due: {commercial.dueDate}</div>
                        </div>
                      </div>
                    </div>

                    {/* 2. Initial Payment Mode Selection (4 Options) */}
                    <div className="space-y-3">
                      <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Initial Payment Collection Mode
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Option B: Full Cleared Payment */}
                        <div
                          onClick={() => {
                            setPaymentMode('CLEARED_FULL');
                            if (firstInvoiceBreakdown) {
                              setCustomPaymentAmount((firstInvoiceBreakdown.grandTotalPaisa / 100).toString());
                            }
                          }}
                          className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${paymentMode === 'CLEARED_FULL'
                            ? 'border-[#9D2558] bg-[#9D2558]/5 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${paymentMode === 'CLEARED_FULL'
                              ? 'bg-[#9D2558] text-white'
                              : 'bg-slate-100 text-slate-600'
                              }`}>
                              <CheckCircle2 className="w-4 h-4" />
                            </div>
                            <div className="space-y-0.5">
                              <div className="font-bold text-xs text-slate-900">
                                Full Cleared Payment
                              </div>
                              <p className="text-[11px] text-slate-500 leading-relaxed">
                                Client settled full first invoice immediately ({firstInvoiceBreakdown ? formatPKR(firstInvoiceBreakdown.grandTotalPaisa) : '—'}). Settles invoice in full with PKR 0 balance.
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Option C: Partial Cleared Payment */}
                        <div
                          onClick={() => setPaymentMode('CLEARED_PARTIAL')}
                          className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${paymentMode === 'CLEARED_PARTIAL'
                            ? 'border-[#9D2558] bg-[#9D2558]/5 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${paymentMode === 'CLEARED_PARTIAL'
                              ? 'bg-[#9D2558] text-white'
                              : 'bg-slate-100 text-slate-600'
                              }`}>
                              <DollarSign className="w-4 h-4" />
                            </div>
                            <div className="space-y-0.5">
                              <div className="font-bold text-xs text-slate-900">
                                Partial Cleared Payment
                              </div>
                              <p className="text-[11px] text-slate-500 leading-relaxed">
                                Client paid a portion upfront. Settles setup fee first (<code>SETUP_FIRST</code>), leaving remaining balance open as accounts receivable.
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Option D: Pending Clearance */}
                        <div
                          onClick={() => setPaymentMode('PENDING_CLEARANCE')}
                          className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${paymentMode === 'PENDING_CLEARANCE'
                            ? 'border-amber-600 bg-amber-50/50 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${paymentMode === 'PENDING_CLEARANCE'
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                              }`}>
                              <Clock className="w-4 h-4" />
                            </div>
                            <div className="space-y-0.5">
                              <div className="font-bold text-xs text-slate-900">
                                Pending Clearance (Cheque / Slip)
                              </div>
                              <p className="text-[11px] text-slate-500 leading-relaxed">
                                Bank deposit slip or cheque submitted. Preserved for review in Payment Verification Desk without crediting bank or settling receivables.
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Option A: Issue Unpaid */}
                        <div
                          onClick={() => setPaymentMode('UNPAID')}
                          className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${paymentMode === 'UNPAID'
                            ? 'border-slate-800 bg-slate-50 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${paymentMode === 'UNPAID'
                              ? 'bg-slate-800 text-white'
                              : 'bg-slate-100 text-slate-600'
                              }`}>
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="space-y-0.5">
                              <div className="font-bold text-xs text-slate-900">
                                Issue Invoice Unpaid
                              </div>
                              <p className="text-[11px] text-slate-500 leading-relaxed">
                                No payment collected now. Invoice is issued with full balance in accounts receivable. No cash account is touched.
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 3. Detailed Payment Inputs when payment is selected */}
                    {paymentMode !== 'UNPAID' && (
                      <div className="p-5 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 border border-white/70 shadow-[0_8px_24px_rgba(24,25,27,0.05)] space-y-4">
                        <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-2">
                          <CreditCard className="w-4 h-4 text-[#9D2558]" />
                          <span>Payment Transaction & Receiving Account</span>
                        </h3>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {/* Receiving Account */}
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-slate-700">
                              Receiving Financial Account {paymentMethod !== 'CASH' && <span className="text-rose-500">*</span>}
                            </label>
                            {paymentMethod === 'CASH' ? (
                              <div className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                                Office Cash Drawer (No online/bank account required)
                              </div>
                            ) : (
                              <>
                                <select
                                  value={selectedAccountId}
                                  onChange={(e) => setSelectedAccountId(e.target.value)}
                                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                                >
                                  {(state.accounts || [])
                                    .filter((acc) => acc.isActive && acc.type !== 'CASH')
                                    .map((acc) => (
                                      <option key={acc.id} value={acc.id}>
                                        {acc.name} ({acc.bankName ? `${acc.bankName} · ` : ''}{acc.accountNumberMasked}) — Bal: {formatPKR(acc.balancePaisa)}
                                      </option>
                                    ))}
                                </select>
                                {errors.paymentAccount && (
                                  <p className="text-[11px] text-rose-600 font-medium">{errors.paymentAccount}</p>
                                )}
                              </>
                            )}
                          </div>

                          {/* Payment Method */}
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-slate-700">
                              Payment Instrument / Method <span className="text-rose-500">*</span>
                            </label>
                            <select
                              value={paymentMethod}
                              onChange={(e) => {
                                const method = e.target.value as PaymentMethod;
                                setPaymentMethod(method);
                                if (business.slug) {
                                  setReferenceNumber(generateDefaultReferenceNumber(business.slug, method));
                                }
                              }}
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                            >
                              <option value="BANK_TRANSFER">Direct Bank Transfer / IBFT</option>
                              <option value="CASH">Office Cash Drawer</option>
                              <option value="JAZZCASH">JazzCash Merchant</option>
                              <option value="EASYPAISA">EasyPaisa Business</option>
                              <option value="CHEQUE">Bank Cheque / Pay Order</option>
                            </select>
                          </div>

                          {/* Payment Amount in PKR */}
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-slate-700">
                              Amount Received (PKR) <span className="text-rose-500">*</span>
                            </label>
                            <div className="relative">
                              <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">PKR</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={
                                  paymentMode === 'CLEARED_FULL'
                                    ? (firstInvoiceBreakdown ? (firstInvoiceBreakdown.grandTotalPaisa / 100).toString() : '0')
                                    : customPaymentAmount
                                }
                                disabled={paymentMode === 'CLEARED_FULL'}
                                onChange={(e) => setCustomPaymentAmount(e.target.value)}
                                placeholder="e.g. 5000"
                                className="w-full pl-12 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] disabled:bg-slate-50 disabled:text-slate-500"
                              />
                            </div>
                            {errors.paymentAmount && (
                              <p className="text-[11px] text-rose-600 font-medium">{errors.paymentAmount}</p>
                            )}

                            {/* Live Settlement Breakdown for Partial Payment */}
                            {paymentMode === 'CLEARED_PARTIAL' && paymentBreakdown && (
                              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-1 mt-2">
                                <div className="flex justify-between text-slate-600">
                                  <span>Setup Fee Settled (SETUP_FIRST):</span>
                                  <strong className="font-mono text-slate-900">{formatPKR(paymentBreakdown.setupSettled)}</strong>
                                </div>
                                <div className="flex justify-between text-slate-600">
                                  <span>Subscription Settled:</span>
                                  <strong className="font-mono text-slate-900">{formatPKR(paymentBreakdown.subSettled)}</strong>
                                </div>
                                <div className="flex justify-between text-slate-900 font-bold pt-1 border-t border-slate-200">
                                  <span>Remaining Receivable (AR):</span>
                                  <span className="font-mono text-[#9D2558]">{formatPKR(paymentBreakdown.openBalance)}</span>
                                </div>
                                {paymentBreakdown.surplus > 0 && (
                                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold mt-1">
                                    ★ Overpayment surplus of {formatPKR(paymentBreakdown.surplus)} will be credited to Customer Advance Khata (liability).
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Warning note for Pending Clearance */}
                            {paymentMode === 'PENDING_CLEARANCE' && (
                              <p className="text-[11px] text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200 mt-1">
                                Note: This payment will be registered with status <code>PENDING_CLEARANCE</code>. It will not credit cash/bank accounts or settle receivables until verified by finance staff.
                              </p>
                            )}
                          </div>

                          {/* Payment Date */}
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-slate-700">
                              Payment Date <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="date"
                              value={paymentDate}
                              onChange={(e) => setPaymentDate(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                            />
                            {errors.paymentDate && (
                              <p className="text-[11px] text-rose-600 font-medium">{errors.paymentDate}</p>
                            )}
                          </div>

                          {/* Receipt Number */}
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-slate-700">
                              Receipt Number <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={receiptNumber}
                              onChange={(e) => setReceiptNumber(e.target.value)}
                              placeholder="e.g. REC-20261102-ROSE"
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                            />
                            {errors.receiptNumber && (
                              <p className="text-[11px] text-rose-600 font-medium">{errors.receiptNumber}</p>
                            )}
                          </div>

                          {/* Reference Number */}
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-slate-700">
                              Transaction Reference / Slip # <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={referenceNumber}
                              onChange={(e) => setReferenceNumber(e.target.value)}
                              placeholder="e.g. TXN-998812"
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                            />
                            {errors.referenceNumber && (
                              <p className="text-[11px] text-rose-600 font-medium">{errors.referenceNumber}</p>
                            )}
                          </div>
                        </div>

                        {/* Payment Notes */}
                        <div className="space-y-1.5 pt-2">
                          <label className="block text-xs font-semibold text-slate-700">
                            Payment Notes / Memo <span className="text-slate-400 font-normal">(Optional)</span>
                          </label>
                          <input
                            type="text"
                            value={paymentNotes}
                            onChange={(e) => setPaymentNotes(e.target.value)}
                            placeholder="e.g. Onboarding fee and first month subscription collected at client office"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                          />
                        </div>
                      </div>
                    )}

                    {/* 4. Preflight Confirmation Checkbox */}
                    <div className="p-4 rounded-2xl bg-linear-to-r from-slate-50 via-white to-slate-50 border border-slate-200/90 flex items-start gap-3">
                      <input
                        type="checkbox"
                        id="confirm-onboard-checkbox"
                        checked={confirmSimulatedPosting}
                        onChange={(e) => setConfirmSimulatedPosting(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded text-[#9D2558] focus:ring-[#9D2558] border-slate-300 cursor-pointer"
                      />
                      <label htmlFor="confirm-onboard-checkbox" className="text-xs text-slate-600 leading-relaxed cursor-pointer">
                        <strong className="text-slate-900 block font-semibold">
                          Confirm platform onboarding execution:
                        </strong>
                        I confirm that the draft commercial specifications and initial payment selections are accurate. Submitting will execute a single atomic <code>ONBOARD_TENANT</code> command to provision the salon company, subscription contract, first invoice, and financial ledger entry.
                      </label>
                    </div>

                    {/* Final Action Dock */}
                    <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={handlePreviousStep}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Previous: Step 5</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCurrentStep(1)}
                          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                        >
                          Edit Draft
                        </button>
                        <button
                          type="button"
                          disabled={!confirmSimulatedPosting || isSubmitting}
                          onClick={handleFinalSubmit}
                          className="px-6 py-2.5 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white text-xs font-bold inline-flex items-center gap-2 shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isSubmitting ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Posting Onboarding...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Complete Salon Onboarding</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Stepper Footer Controls for Steps 1 through 5 */}
            {currentStep < 6 && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                {currentStep > 1 ? (
                  <button
                    type="button"
                    onClick={handlePreviousStep}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('/tenants')}
                    className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleNextStep}
                  className="px-5 py-2.5 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md hover:shadow-lg transition-all cursor-pointer"
                >
                  <span>Continue to Step {currentStep + 1}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Live Draft Summary Sidebar (Col 4) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/65 backdrop-blur-2xl ring-1 ring-inset ring-white/80 shadow-[0_10px_32px_rgba(157,37,88,0.08)] border border-white/90 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-xs font-bold text-slate-900">Draft Contract Summary</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                Step {currentStep} of 6
              </span>
            </div>

            {/* Salon Business Badge */}
            <div className="space-y-1">
              <span className="text-[10px] text-slate-400 font-semibold uppercase">Salon Client</span>
              <div className="font-bold text-slate-900 text-sm">
                {business.name || <span className="text-slate-400 italic">Not yet entered</span>}
              </div>
              <div className="text-xs font-mono text-slate-500">
                {business.slug ? `/${business.slug}` : '—'}
              </div>
            </div>

            {/* Plan & Tier */}
            <div className="space-y-1 pt-2 border-t border-slate-100">
              <span className="text-[10px] text-slate-400 font-semibold uppercase">Selected Tier</span>
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#9D2558] text-sm">{commercial.planCode} Tier</span>
                <span className="text-[10px] font-semibold text-slate-500 uppercase">
                  {commercial.billingCycle}
                </span>
              </div>
              <div className="text-xs text-slate-500">
                {branches.length} Location(s) ({effectivePlanVersion?.includedBranches || 1} included)
              </div>
            </div>

            {/* First Invoice Total Preview */}
            <div className="p-3.5 rounded-xl bg-linear-to-br from-[#9D2558]/5 via-white to-[#9D2558]/10 border border-[#9D2558]/20 space-y-1">
              <span className="text-[10px] text-slate-500 font-semibold uppercase block">
                Estimated First Invoice
              </span>
              <div className="text-xl font-bold text-[#9D2558] font-mono tabular-nums">
                {firstInvoiceBreakdown ? formatPKR(firstInvoiceBreakdown.grandTotalPaisa) : '—'}
              </div>
              <div className="text-[10px] text-slate-400">
                Due: {commercial.dueDate}
              </div>
            </div>

            {/* Wizard Checklist */}
            <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
              <span className="text-[10px] text-slate-400 font-semibold uppercase block">
                Validation Status
              </span>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-slate-700">
                  {business.name && validateSlug(business.slug, existingSlugs).isValid ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <div className="w-3.5 h-3.5 rounded-full border border-slate-300" />
                  )}
                  <span className={business.name ? 'font-medium' : 'text-slate-400'}>Business Identity</span>
                </div>

                <div className="flex items-center gap-2 text-slate-700">
                  {branches.length > 0 && branches[0].name ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <div className="w-3.5 h-3.5 rounded-full border border-slate-300" />
                  )}
                  <span className={branches[0].name ? 'font-medium' : 'text-slate-400'}>Branch Locations ({branches.length})</span>
                </div>

                <div className="flex items-center gap-2 text-slate-700">
                  {owner.name && owner.email ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <div className="w-3.5 h-3.5 rounded-full border border-slate-300" />
                  )}
                  <span className={owner.name ? 'font-medium' : 'text-slate-400'}>Owner Credentials</span>
                </div>

                <div className="flex items-center gap-2 text-slate-700">
                  {commercial.planCode ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <div className="w-3.5 h-3.5 rounded-full border border-slate-300" />
                  )}
                  <span className="font-medium">Plan Contract ({commercial.planCode})</span>
                </div>

                <div className="flex items-center gap-2 text-slate-700">
                  {firstInvoiceBreakdown ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <div className="w-3.5 h-3.5 rounded-full border border-slate-300" />
                  )}
                  <span className={firstInvoiceBreakdown ? 'font-medium' : 'text-slate-400'}>First Invoice Computed</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
