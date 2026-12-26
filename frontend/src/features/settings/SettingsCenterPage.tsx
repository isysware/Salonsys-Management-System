/**
 * SalonSys SaaS Platform Portal — System & Company Settings Center
 * 
 * Centralized commercial, localization, billing lifecycle, tax policy,
 * invoice branding, settlement account routing, and configuration audit trail.
 * 
 * Batch 10A Feature.
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Building2,
  Globe,
  Percent,
  Receipt,
  Calendar,
  CreditCard,
  History,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Lock,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { developerApi, settingsApi } from '../../api/domain';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../api/client';
import { selectSystemSettings } from '../../domain/selectors';
import {
  SystemSettings,
  RegionalSettings,
  TaxAndDiscountPolicy,
  BillingDefaultSettings,
  InvoiceStatementPreferences,
  PaymentAccountPreferences,
} from '../../domain/constants/systemSettings';
import { CompanyProfile } from '../../domain/constants/companyProfile';
import { PaymentMethod } from '../../domain/types';

type SettingsTab =
  | 'COMPANY_PROFILE'
  | 'REGIONAL'
  | 'TAX_DISCOUNT'
  | 'INVOICE_STATEMENT'
  | 'BILLING_LIFECYCLE'
  | 'PAYMENT_CHANNELS'
  | 'AUDIT_LOG';

export function SettingsCenterPage() {
  const { state, refreshFromBackend } = usePlatformStore();
  const { user } = useAuth();
  const currentSettings = selectSystemSettings(state);

  const [activeTab, setActiveTab] = useState<SettingsTab>('COMPANY_PROFILE');
  const [savedBaseline, setSavedBaseline] = useState<SystemSettings>(() =>
    JSON.parse(JSON.stringify(currentSettings))
  );
  const [isSaving, setIsSaving] = useState(false);
  const [draftSettings, setDraftSettings] = useState<SystemSettings>(() =>
    JSON.parse(JSON.stringify(currentSettings))
  );
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [isDevResetting, setIsDevResetting] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    settingsApi
      .get()
      .then((res) => {
        if (res && typeof res === 'object') {
          setSavedBaseline((prev) => ({ ...prev, ...(res as Partial<SystemSettings>) }));
          setDraftSettings((prev) => ({ ...prev, ...(res as Partial<SystemSettings>) }));
        }
      })
      .catch(() => {});
  }, []);

  // Auto-dismiss toast
  useEffect(() => {
    if (!successToast) return;
    const timer = setTimeout(() => {
      setSuccessToast(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [successToast]);

  // Check if draft has unsaved changes
  const isDirty = useMemo(() => {
    return JSON.stringify(draftSettings) !== JSON.stringify(savedBaseline);
  }, [draftSettings, savedBaseline]);

  // Validation function
  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!draftSettings.companyProfile.tradeName.trim()) {
      errors.tradeName = 'Trade name is required.';
    }
    if (!draftSettings.companyProfile.legalName.trim()) {
      errors.legalName = 'Legal entity name is required.';
    }
    if (
      !draftSettings.companyProfile.supportEmail.trim() ||
      !draftSettings.companyProfile.supportEmail.includes('@')
    ) {
      errors.supportEmail = 'Valid support email address is required.';
    }

    if (
      draftSettings.taxAndDiscounts.defaultTaxRatePercent < 0 ||
      draftSettings.taxAndDiscounts.defaultTaxRatePercent > 100
    ) {
      errors.taxRate = 'Tax percent must be between 0% and 100%.';
    }
    if (
      draftSettings.taxAndDiscounts.maxDiscountPercentAllowed < 0 ||
      draftSettings.taxAndDiscounts.maxDiscountPercentAllowed > 100
    ) {
      errors.maxDiscount = 'Max discount percent must be between 0% and 100%.';
    }

    if (draftSettings.billingDefaults.gracePeriodDays < 0) {
      errors.gracePeriodDays = 'Grace period cannot be negative.';
    }
    if (draftSettings.billingDefaults.invoiceLeadDays < 1) {
      errors.invoiceLeadDays = 'Invoice generation lead time must be at least 1 day.';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveChanges = async () => {
    if (isSaving || !validate()) {
      return;
    }
    setIsSaving(true);
    setErrorToast(null);
    try {
      const updatePayload = {
        companyProfile: draftSettings.companyProfile,
        regional: draftSettings.regional,
        taxAndDiscounts: draftSettings.taxAndDiscounts,
        billingDefaults: draftSettings.billingDefaults,
      };
      const saved = await settingsApi.update(updatePayload);
      if (saved && typeof saved === 'object') {
        setSavedBaseline((prev) => ({ ...prev, ...(saved as Partial<SystemSettings>) }));
        setDraftSettings((prev) => ({ ...prev, ...(saved as Partial<SystemSettings>) }));
      }
      await refreshFromBackend?.();
      setSuccessToast('Settings saved successfully');
    } catch (err) {
      setErrorToast(err instanceof ApiError ? err.message : 'Failed to save system settings.');
    } finally {
      setIsSaving(false);
    }

  };

  const handleResetToDefaults = async () => {
    setIsSaving(true);
    setErrorToast(null);
    try {
      const reset = await settingsApi.reset();
      if (reset && typeof reset === 'object') {
        setSavedBaseline((prev) => ({ ...prev, ...(reset as Partial<SystemSettings>) }));
        setDraftSettings((prev) => ({ ...prev, ...(reset as Partial<SystemSettings>) }));
      }
      setIsResetModalOpen(false);
      setSuccessToast('System settings restored to canonical defaults.');
    } catch (err) {
      setIsResetModalOpen(false);
      setErrorToast(err instanceof ApiError ? err.message : 'Failed to reset system settings.');
    }
  };

  const handleResetDevelopmentData = async () => {
    const confirmed = window.confirm(
      'DELETE ALL LOCAL DEVELOPMENT DATA? This removes salons, subscriptions, invoices, payments, accounts, users, audit history and integration records from salonsys_platform_dev. Plans, roles, permissions and the protected Super Admin remain.'
    );
    if (!confirmed) return;
    setIsDevResetting(true);
    setIsSaving(true);
    setErrorToast(null);
    try {
      const result = await developerApi.resetDevelopmentData();
      setSuccessToast(`Development data reset complete. ${Object.values(result.deleted).reduce((sum, count) => sum + count, 0)} records deleted.`);
      window.setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setErrorToast(err instanceof ApiError ? err.message : 'Development data reset failed.');
    } finally {
      setIsDevResetting(false);
    }
  };

  // Updaters for draft sections
  const updateProfile = (patch: Partial<CompanyProfile>) => {
    setDraftSettings((prev) => ({
      ...prev,
      companyProfile: { ...prev.companyProfile, ...patch },
    }));
  };

  const updateRegional = (patch: Partial<RegionalSettings>) => {
    setDraftSettings((prev) => ({
      ...prev,
      regional: { ...prev.regional, ...patch },
    }));
  };

  const updateTax = (patch: Partial<TaxAndDiscountPolicy>) => {
    setDraftSettings((prev) => ({
      ...prev,
      taxAndDiscounts: { ...prev.taxAndDiscounts, ...patch },
    }));
  };

  const updateInvoice = (patch: Partial<InvoiceStatementPreferences>) => {
    setDraftSettings((prev) => ({
      ...prev,
      invoicePreferences: { ...prev.invoicePreferences, ...patch },
    }));
  };

  const updateBilling = (patch: Partial<BillingDefaultSettings>) => {
    setDraftSettings((prev) => ({
      ...prev,
      billingDefaults: { ...prev.billingDefaults, ...patch },
    }));
  };

  const updatePayment = (patch: Partial<PaymentAccountPreferences>) => {
    setDraftSettings((prev) => ({
      ...prev,
      paymentPreferences: { ...prev.paymentPreferences, ...patch },
    }));
  };

  // Active bank and clearing accounts
  const activeAccounts = useMemo(() => {
    return state.accounts.filter((a) => a.isActive);
  }, [state.accounts]);

  // System audit log events
  const systemAuditEvents = useMemo(() => {
    return (state.auditEvents || [])
      .filter((e) => e.type === 'system' || e.action.includes('SETTINGS'))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [state.auditEvents]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
      {/* 1. Header & Global Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <span>System & Company Settings</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
              Batch 10A
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Configure platform parameters, commercial tax & billing policies, invoice templates, and sovereign localization defaults.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsResetModalOpen(true)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>Reset to Defaults</span>
          </button>

          {import.meta.env.DEV && user?.roleCode === 'SUPER_ADMIN' && (
            <button
              type="button"
              onClick={handleResetDevelopmentData}
              disabled={isDevResetting}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isDevResetting ? 'Resetting…' : 'Reset Dev Data'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveChanges}
            disabled={!isDirty || isSaving}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer ${
              isDirty
                ? 'bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white hover:opacity-95 shadow-[#9D2558]/20'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Changes</span>
            {isDirty && (
              <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse" />
            )}
          </button>
        </div>
      </div>

      {/* Unsaved Changes Banner */}
      {isDirty && (
        <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>
              <strong>Unsaved Changes Detected:</strong> You have modified system configuration parameters. Click <strong>Save Changes</strong> to commit.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDraftSettings(JSON.parse(JSON.stringify(currentSettings)))}
            className="text-[11px] font-bold text-amber-800 underline hover:text-amber-950 cursor-pointer"
          >
            Discard Edits
          </button>
        </div>
      )}

      {/* Success Notification */}
      {successToast && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs shadow-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* 2. Top 4 Compact Rose Velvet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Corporate Standing */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Corporate Standing</span>
            <Building2 className="w-4 h-4 text-[#9D2558]" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 truncate">
              {draftSettings.companyProfile.tradeName}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {draftSettings.companyProfile.legalName}
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                draftSettings.companyProfile.isVerifiedCorporate
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              {draftSettings.companyProfile.isVerifiedCorporate ? 'Verified Corporate' : 'Portal Brand'}
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              {draftSettings.companyProfile.country}
            </span>
          </div>
        </div>

        {/* Card 2: Commercial Tax & Discount */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Tax & Discount Policy</span>
            <Percent className="w-4 h-4 text-[#9D2558]" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 tabular-nums">
              {draftSettings.taxAndDiscounts.defaultTaxRatePercent}% Sales Tax
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Max Discount: {draftSettings.taxAndDiscounts.maxDiscountPercentAllowed}% • {draftSettings.taxAndDiscounts.isTaxInclusiveDefault ? 'Inclusive' : 'Exclusive'}
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-[#9D2558] border border-rose-200 truncate max-w-[140px]">
              {draftSettings.taxAndDiscounts.taxLabel}
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              {draftSettings.taxAndDiscounts.requireDiscountJustification ? 'Mandatory Reason' : 'Discretionary'}
            </span>
          </div>
        </div>

        {/* Card 3: Billing & Lifecycle Defaults */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Billing Lifecycle</span>
            <Calendar className="w-4 h-4 text-[#9D2558]" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 tabular-nums">
              {draftSettings.billingDefaults.gracePeriodDays}d Grace • {draftSettings.billingDefaults.invoiceLeadDays}d Lead
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Auto-Renew: {draftSettings.billingDefaults.autoRenewDefault ? 'Enabled' : 'Disabled'} • Partial: {draftSettings.billingDefaults.allowPartialPayments ? 'Allowed' : 'Disallowed'}
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" />
              <span>One-Time Setup Fee</span>
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              3 Notice Windows
            </span>
          </div>
        </div>

        {/* Card 4: Settlement Accounts */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Settlement Routing</span>
            <CreditCard className="w-4 h-4 text-[#9D2558]" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 truncate">
              {activeAccounts.find((a) => a.id === draftSettings.paymentPreferences.defaultReceivingAccountId)?.name || 'Default Clearing'}
            </div>
            <div className="text-[11px] text-slate-500">
              {activeAccounts.length} Active Settlement Accounts
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                draftSettings.paymentPreferences.requireProofUploadForBankTransfer
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              Proofs: {draftSettings.paymentPreferences.requireProofUploadForBankTransfer ? 'Mandatory' : 'Optional'}
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              PKR Clearing
            </span>
          </div>
        </div>
      </div>

      {/* 3. Section Tabs Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 pb-1 scrollbar-thin">
        {[
          { id: 'COMPANY_PROFILE', label: 'Company Profile', icon: Building2 },
          { id: 'REGIONAL', label: 'Regional & Time', icon: Globe },
          { id: 'TAX_DISCOUNT', label: 'Tax & Discounts', icon: Percent },
          { id: 'INVOICE_STATEMENT', label: 'Invoice & Statements', icon: Receipt },
          { id: 'BILLING_LIFECYCLE', label: 'Billing & Lifecycle', icon: Calendar },
          { id: 'PAYMENT_CHANNELS', label: 'Payment Channels', icon: CreditCard },
          { id: 'AUDIT_LOG', label: 'Audit Trail', icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as SettingsTab)}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#9D2558] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 4. Tab Content Area */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
        
        {/* TAB 1: COMPANY PROFILE */}
        {activeTab === 'COMPANY_PROFILE' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Company Profile & Corporate Credentials
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Maintain public trade identity, portal coordinates, and optional verified corporate taxation credentials.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Brand / Trade Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={draftSettings.companyProfile.tradeName}
                  onChange={(e) => updateProfile({ tradeName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  placeholder="e.g. SalonSys"
                />
                {validationErrors.tradeName && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{validationErrors.tradeName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Operating Portal / Subdomain <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={draftSettings.companyProfile.operatingPortal}
                  onChange={(e) => updateProfile({ operatingPortal: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  placeholder="e.g. salonsys.isysware.com"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Legal Entity Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={draftSettings.companyProfile.legalName}
                  onChange={(e) => updateProfile({ legalName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  placeholder="e.g. iSysware Technologies (Pvt) Ltd"
                />
                {validationErrors.legalName && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{validationErrors.legalName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Official Support Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={draftSettings.companyProfile.supportEmail}
                  onChange={(e) => updateProfile({ supportEmail: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  placeholder="e.g. support@salonsys.pk"
                />
                {validationErrors.supportEmail && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{validationErrors.supportEmail}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Support Telephone
                </label>
                <input
                  type="text"
                  value={draftSettings.companyProfile.phone || ''}
                  onChange={(e) => updateProfile({ phone: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  placeholder="+92 51 8892300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Official Website
                </label>
                <input
                  type="url"
                  value={draftSettings.companyProfile.website || ''}
                  onChange={(e) => updateProfile({ website: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  placeholder="https://salonsys.pk"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jurisdiction & Country
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftSettings.companyProfile.jurisdiction || 'Federal Capital Territory, Islamabad'}
                    onChange={(e) => updateProfile({ jurisdiction: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                    placeholder="Federal Capital Territory, Islamabad"
                  />
                  <input
                    type="text"
                    disabled
                    value={draftSettings.companyProfile.country}
                    className="w-32 px-3 py-2 rounded-xl text-xs bg-slate-100 border border-slate-200 text-slate-500 font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Verified Corporate Credentials Safeguard Block */}
            <div className="mt-8 p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#9D2558]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      Verified Corporate Credentials Safeguard
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-500 max-w-2xl leading-relaxed">
                    SaaS accounting integrity rule: Unverified NTN, STRN, and physical incorporation addresses must NOT be published on official invoices or public statements unless verified and explicitly enabled.
                  </p>
                </div>

                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={draftSettings.companyProfile.isVerifiedCorporate || false}
                    onChange={(e) => updateProfile({ isVerifiedCorporate: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#9D2558]"></div>
                </label>
              </div>

              {draftSettings.companyProfile.isVerifiedCorporate ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      NTN (National Tax Number)
                    </label>
                    <input
                      type="text"
                      value={draftSettings.companyProfile.taxNumberNTN || ''}
                      onChange={(e) => updateProfile({ taxNumberNTN: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                      placeholder="e.g. 8923412-7"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      STRN (Sales Tax Registration Number)
                    </label>
                    <input
                      type="text"
                      value={draftSettings.companyProfile.registrationNumberSTRN || ''}
                      onChange={(e) => updateProfile({ registrationNumberSTRN: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                      placeholder="e.g. 3277876123456"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Registered Incorporation Office Address
                    </label>
                    <textarea
                      rows={2}
                      value={draftSettings.companyProfile.registeredAddress || ''}
                      onChange={(e) => updateProfile({ registeredAddress: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                      placeholder="e.g. Suite 402, Software Technology Park, Islamabad, Pakistan"
                    />
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 italic pt-1">
                  Corporate taxation fields are suppressed on public client invoices and khata statements.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: REGIONAL LOCALIZATION */}
        {activeTab === 'REGIONAL' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Regional Localization & Fiscal Preferences
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pakistan sovereign baseline settings for General Ledger currency, timezone, and calendar representations.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Sovereign Baseline Currency */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Functional Base Currency <span className="text-slate-400 font-normal">(Locked)</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    disabled
                    value="PKR — Pakistani Rupee (Paisa Baseline)"
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-100 border border-slate-200 text-slate-700 font-bold"
                  />
                  <div className="absolute right-3 top-2.5">
                    <Lock className="w-4 h-4 text-slate-400" />
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Sovereign PKR baseline locked for General Ledger and fiscal compliance. Sub-units calculated in integer Paisa (1 PKR = 100 Paisa).
                </p>
              </div>

              {/* Timezone */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  System Operating Timezone
                </label>
                <select
                  value={draftSettings.regional.timezone}
                  onChange={(e) => updateRegional({ timezone: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] bg-white cursor-pointer"
                >
                  <option value="Asia/Karachi">Asia/Karachi (PKT - UTC+05:00)</option>
                  <option value="Asia/Dubai">Asia/Dubai (GST - UTC+04:00)</option>
                  <option value="UTC">UTC (Coordinated Universal Time)</option>
                </select>
              </div>

              {/* Date Format */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Date Representation Format
                </label>
                <select
                  value={draftSettings.regional.dateFormat}
                  onChange={(e) => updateRegional({ dateFormat: e.target.value as 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MMM DD, YYYY' })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] bg-white cursor-pointer"
                >
                  <option value="YYYY-MM-DD">YYYY-MM-DD (ISO Standard — e.g. 2026-11-02)</option>
                  <option value="DD/MM/YYYY">DD/MM/YYYY (Pakistan Standard — e.g. 02/11/2026)</option>
                  <option value="MMM DD, YYYY">MMM DD, YYYY (Verbose — e.g. Nov 02, 2026)</option>
                </select>
              </div>

              {/* Time Format */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Clock & Time Format
                </label>
                <select
                  value={draftSettings.regional.timeFormat}
                  onChange={(e) => updateRegional({ timeFormat: e.target.value as '12h' | '24h' })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] bg-white cursor-pointer"
                >
                  <option value="12h">12-Hour Clock (e.g. 03:45 PM)</option>
                  <option value="24h">24-Hour Military Clock (e.g. 15:45)</option>
                </select>
              </div>

              {/* Fiscal Year Start */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Fiscal Financial Year Start
                </label>
                <select
                  value={draftSettings.regional.fiscalYearStartMonth}
                  onChange={(e) => updateRegional({ fiscalYearStartMonth: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] bg-white cursor-pointer"
                >
                  <option value={7}>July 1st (Pakistan Statutory Fiscal Cycle)</option>
                  <option value={1}>January 1st (Calendar Year Cycle)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TAX & DISCOUNTS */}
        {activeTab === 'TAX_DISCOUNT' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Commercial Tax & Discount Policies
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Define provincial sales tax rates, inclusion model, and commercial discount ceilings.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Default Sales Tax Rate (%) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={draftSettings.taxAndDiscounts.defaultTaxRatePercent}
                    onChange={(e) => updateTax({ defaultTaxRatePercent: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] tabular-nums"
                  />
                  <div className="absolute right-3 top-2.5 text-xs font-bold text-slate-400">
                    %
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Standard Punjab Revenue Authority (PRA) service sales tax rate is 16%.
                </p>
                {validationErrors.taxRate && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{validationErrors.taxRate}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tax Display Label on Invoices
                </label>
                <input
                  type="text"
                  value={draftSettings.taxAndDiscounts.taxLabel}
                  onChange={(e) => updateTax({ taxLabel: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  placeholder="PRA / Provincial Services Sales Tax (16%)"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Maximum Allowable Commercial Discount (%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={draftSettings.taxAndDiscounts.maxDiscountPercentAllowed}
                    onChange={(e) => updateTax({ maxDiscountPercentAllowed: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] tabular-nums"
                  />
                  <div className="absolute right-3 top-2.5 text-xs font-bold text-slate-400">
                    %
                  </div>
                </div>
                {validationErrors.maxDiscount && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{validationErrors.maxDiscount}</p>
                )}
              </div>

              {/* Tax Inclusion Toggle */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tax Computation Model
                </label>
                <div className="flex items-center gap-4 mt-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700">
                    <input
                      type="radio"
                      name="taxInclusive"
                      checked={!draftSettings.taxAndDiscounts.isTaxInclusiveDefault}
                      onChange={() => updateTax({ isTaxInclusiveDefault: false })}
                      className="text-[#9D2558] focus:ring-[#9D2558]"
                    />
                    <span><strong>Tax Exclusive</strong> (Tax added on top of plan subtotal)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700">
                    <input
                      type="radio"
                      name="taxInclusive"
                      checked={draftSettings.taxAndDiscounts.isTaxInclusiveDefault}
                      onChange={() => updateTax({ isTaxInclusiveDefault: true })}
                      className="text-[#9D2558] focus:ring-[#9D2558]"
                    />
                    <span><strong>Tax Inclusive</strong> (Included in price)</span>
                  </label>
                </div>
              </div>

              {/* Require Discount Justification */}
              <div className="sm:col-span-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Enforce Mandatory Written Discount Justification
                  </div>
                  <div className="text-[11px] text-slate-500">
                    When enabled, generating any invoice with a non-zero discount requires a recorded commercial reason for audit logs.
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={draftSettings.taxAndDiscounts.requireDiscountJustification}
                    onChange={(e) => updateTax({ requireDiscountJustification: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#9D2558]"></div>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: INVOICE & STATEMENTS */}
        {activeTab === 'INVOICE_STATEMENT' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Invoice, Receipt & Statement Preferences
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Control document prefixes, payment instructions, and official printable statement footers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Invoice Prefix
                </label>
                <input
                  type="text"
                  value={draftSettings.invoicePreferences.invoicePrefix}
                  onChange={(e) => updateInvoice({ invoicePrefix: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] font-mono"
                  placeholder="INV-"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Receipt Prefix
                </label>
                <input
                  type="text"
                  value={draftSettings.invoicePreferences.receiptPrefix}
                  onChange={(e) => updateInvoice({ receiptPrefix: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] font-mono"
                  placeholder="REC-"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Credit Note Prefix
                </label>
                <input
                  type="text"
                  value={draftSettings.invoicePreferences.creditNotePrefix}
                  onChange={(e) => updateInvoice({ creditNotePrefix: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] font-mono"
                  placeholder="CN-"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Refund Prefix
                </label>
                <input
                  type="text"
                  value={draftSettings.invoicePreferences.refundPrefix}
                  onChange={(e) => updateInvoice({ refundPrefix: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] font-mono"
                  placeholder="REF-"
                />
              </div>
            </div>

            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Display Settlement Bank Details on Printable Invoices
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Show verified bank account numbers and beneficiary instructions on generated PDF and print views.
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={draftSettings.invoicePreferences.showBankDetailsOnInvoices}
                    onChange={(e) => updateInvoice({ showBankDetailsOnInvoices: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#9D2558]"></div>
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Bank Transfer Payment Instructions
                </label>
                <textarea
                  rows={2}
                  value={draftSettings.invoicePreferences.paymentInstructions}
                  onChange={(e) => updateInvoice({ paymentInstructions: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Default Invoice Commercial Terms & Notes
                </label>
                <textarea
                  rows={2}
                  value={draftSettings.invoicePreferences.defaultNotes}
                  onChange={(e) => updateInvoice({ defaultNotes: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Official Statement Legal Footer Notice
                </label>
                <textarea
                  rows={2}
                  value={draftSettings.invoicePreferences.footerNote}
                  onChange={(e) => updateInvoice({ footerNote: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: BILLING & LIFECYCLE */}
        {activeTab === 'BILLING_LIFECYCLE' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Subscription Lifecycle & Billing Defaults
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Define renewal lead times, grace periods, reminder notice schedules, and setup fee recurrence rules.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Default Grace Period (Days) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="30"
                    value={draftSettings.billingDefaults.gracePeriodDays}
                    onChange={(e) => updateBilling({ gracePeriodDays: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] tabular-nums"
                  />
                  <div className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">
                    days
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Tenants entering OVERDUE status remain in GRACE period before automatic SUSPENSION.
                </p>
                {validationErrors.gracePeriodDays && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{validationErrors.gracePeriodDays}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Invoice Generation Lead Time (Days) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={draftSettings.billingDefaults.invoiceLeadDays}
                    onChange={(e) => updateBilling({ invoiceLeadDays: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] tabular-nums"
                  />
                  <div className="absolute right-3 top-2.5 text-xs text-slate-400 font-bold">
                    days prior
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  How many days before subscription expiry renewal invoices are automatically queued.
                </p>
                {validationErrors.invoiceLeadDays && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{validationErrors.invoiceLeadDays}</p>
                )}
              </div>

              {/* Auto Renewal Toggle */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Default Auto-Renewal Enabled
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Newly onboarded subscriptions default to auto-renewal.
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={draftSettings.billingDefaults.autoRenewDefault}
                    onChange={(e) => updateBilling({ autoRenewDefault: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#9D2558]"></div>
                </label>
              </div>

              {/* Partial Payments Toggle */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Permit Partial Invoice Payments
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Allow recording payments less than total invoice amount.
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={draftSettings.billingDefaults.allowPartialPayments}
                    onChange={(e) => updateBilling({ allowPartialPayments: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#9D2558]"></div>
                </label>
              </div>
            </div>

            {/* Invariant Setup Fee Policy Card */}
            <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 flex items-start gap-3">
              <Lock className="w-4 h-4 text-purple-700 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-xs font-bold text-purple-900 flex items-center gap-2">
                  <span>Strict One-Time Setup Fee Invariant</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-purple-200/80 text-purple-800">
                    System Law
                  </span>
                </div>
                <p className="text-[11px] text-purple-800/90 leading-relaxed">
                  Setup fees are billed strictly once during initial tenant onboarding. In accordance with SalonSys SaaS commercial rules, renewal invoices generated via single or batch processes omit setup fees unconditionally.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: PAYMENT CHANNELS */}
        {activeTab === 'PAYMENT_CHANNELS' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Settlement & Payment Preferences
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Route subscription collections to designated bank and microfinance accounts.
              </p>
            </div>

            <div className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Primary Default Receiving Account
                </label>
                <select
                  value={draftSettings.paymentPreferences.defaultReceivingAccountId}
                  onChange={(e) => updatePayment({ defaultReceivingAccountId: e.target.value })}
                  className="w-full max-w-md px-3.5 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] bg-white cursor-pointer"
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} — {acc.type} ({acc.accountNumberMasked})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Selected account serves as pre-selected default destination on Receive Payment drawers.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Accepted Payment Channels
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { id: 'BANK_TRANSFER', label: 'Bank Transfer' },
                    { id: 'CASH', label: 'Cash Drawer' },
                    { id: 'CHEQUE', label: 'Cheque' },
                    { id: 'JAZZCASH', label: 'JazzCash' },
                    { id: 'EASYPAISA', label: 'EasyPaisa' },
                  ].map((method) => {
                    const isChecked = draftSettings.paymentPreferences.preferredMethods.includes(
                      method.id as PaymentMethod
                    );
                    return (
                      <label
                        key={method.id}
                        className={`p-3 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-rose-50/60 border-[#9D2558]/30 text-slate-900 font-bold'
                            : 'bg-white border-slate-200 text-slate-500 font-medium'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const current = [...draftSettings.paymentPreferences.preferredMethods];
                            if (e.target.checked) {
                              updatePayment({
                                preferredMethods: [...current, method.id as PaymentMethod],
                              });
                            } else {
                              updatePayment({
                                preferredMethods: current.filter((m) => m !== method.id),
                              });
                            }
                          }}
                          className="rounded text-[#9D2558] focus:ring-[#9D2558]"
                        />
                        <span className="text-xs">{method.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Require Proof of Payment Attachment for Bank Transfers
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Mandate digital slip or screenshot upload before marking bank wires as cleared.
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={draftSettings.paymentPreferences.requireProofUploadForBankTransfer}
                    onChange={(e) => updatePayment({ requireProofUploadForBankTransfer: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#9D2558]"></div>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: AUDIT LOG */}
        {activeTab === 'AUDIT_LOG' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Configuration Audit Trail
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Immutable chronological log of all administrative setting updates and policy revisions.
              </p>
            </div>

            {systemAuditEvents.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-100 text-slate-400 text-xs">
                No system configuration modifications recorded in this session.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                      <th className="py-2.5 px-3 font-bold uppercase tracking-wider text-[10px]">Timestamp</th>
                      <th className="py-2.5 px-3 font-bold uppercase tracking-wider text-[10px]">Actor</th>
                      <th className="py-2.5 px-3 font-bold uppercase tracking-wider text-[10px]">Action</th>
                      <th className="py-2.5 px-3 font-bold uppercase tracking-wider text-[10px]">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {systemAuditEvents.map((event) => (
                      <tr key={event.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {event.timestamp.replace('T', ' ').slice(0, 19)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {event.actorName || event.actorId}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-bold text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {event.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-mono text-[11px]">
                          {event.details ? JSON.stringify(event.details).slice(0, 80) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. Reset to Defaults Confirmation Modal */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Reset System Settings?
                </h3>
                <p className="text-[11px] text-slate-500">
                  Canonical SaaS Parameter Restoration
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to restore all company profiles, regional localization, tax policies, billing defaults, and invoice preferences to canonical factory defaults?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetToDefaults}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors shadow-sm cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
