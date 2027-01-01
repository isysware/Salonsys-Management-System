/**
 * SalonSys SaaS Platform Portal — Internal Account Fund Transfer Modal
 * 
 * Transfers liquid funds between company accounts:
 * - Debits destination asset account, credits source asset account
 * - Zero revenue, zero expense, zero collection inflation
 * - Enforces liquidity check, account active check, duplicate prevention
 */

import React, { useState, useMemo } from 'react';
import { uuidV4 } from '../../../lib/uuid';
import {
  X,
  ArrowLeftRight,
  Landmark,
  Wallet,
  Coins,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Info,
  DollarSign,
  ArrowRight,
} from 'lucide-react';
import { usePlatformStore } from '../../../store/PlatformStore';
import { accountsApi } from '../../../api/finance';
import { ApiError } from '../../../api/client';
import {
  formatPKR,
  parsePKRInput,
  paisaToRupees,
  rupeesToPaisa,
  subtractPaisa,
  addPaisa,
} from '../../../domain/calculations/money';
import {
  validateFundTransfer,
  getAccountTypeLabel,
} from '../../../domain/calculations/accountLedger';
import { PaymentAccount } from '../../../domain/types';

export interface TransferFundsModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedSourceAccountId?: string;
  onSuccess?: (transferId?: string) => void;
}

export const PRESET_TRANSFER_REASONS = [
  'Bank to cash petty cash float withdrawal',
  'Merchant wallet revenue settlement to operating bank',
  'Inter-bank liquidity rebalancing',
  'Cash deposit to operating bank account',
  'Reserve allocation for operating expenses',
];

export function TransferFundsModal({
  isOpen,
  onClose,
  preselectedSourceAccountId,
  onSuccess,
}: TransferFundsModalProps) {
  const { state, dispatch } = usePlatformStore();

  const accounts = useMemo(() => state.accounts || [], [state.accounts]);
  const activeAccounts = useMemo(() => accounts.filter((a) => a.isActive), [accounts]);

  // Form State
  const [fromAccountId, setFromAccountId] = useState<string>(
    preselectedSourceAccountId || activeAccounts[0]?.id || ''
  );
  const [toAccountId, setToAccountId] = useState<string>(() => {
    const candidate = activeAccounts.find((a) => a.id !== (preselectedSourceAccountId || activeAccounts[0]?.id));
    return candidate ? candidate.id : '';
  });
  const [amountRupees, setAmountRupees] = useState<string>('');
  const [reason, setReason] = useState<string>(PRESET_TRANSFER_REASONS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [isCustomReason, setIsCustomReason] = useState<boolean>(false);
  const [actor, setActor] = useState<string>('Finance Controller');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync preselectedSourceAccountId when opened
  React.useEffect(() => {
    if (preselectedSourceAccountId) {
      setFromAccountId(preselectedSourceAccountId);
      const other = activeAccounts.find((a) => a.id !== preselectedSourceAccountId);
      if (other) {
        setToAccountId(other.id);
      }
    }
  }, [preselectedSourceAccountId, activeAccounts]);

  const sourceAccount = accounts.find((a) => a.id === fromAccountId);
  const destAccount = accounts.find((a) => a.id === toAccountId);

  const amountPaisa = useMemo(() => {
    const parsed = parsePKRInput(amountRupees);
    return parsed !== null && parsed > 0 ? parsed : 0;
  }, [amountRupees]);

  const effectiveReason = isCustomReason ? customReason.trim() : reason;

  const validation = useMemo(() => {
    return validateFundTransfer(state, fromAccountId, toAccountId, amountPaisa, effectiveReason);
  }, [state, fromAccountId, toAccountId, amountPaisa, effectiveReason]);

  // Projected Balances
  const projectedSourceBalance = sourceAccount
    ? Math.max(0, subtractPaisa(sourceAccount.balancePaisa, amountPaisa))
    : 0;
  const projectedDestBalance = destAccount
    ? addPaisa(destAccount.balancePaisa, amountPaisa)
    : 0;

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.isValid) {
      setErrorMessage(validation.error || 'Please correct transfer errors.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await accountsApi.transfer(
        {
          fromAccountId,
          toAccountId,
          amountPaisa,
          reason: effectiveReason,
        },
        uuidV4(),
      );

      setIsSubmitting(false);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: unknown) {
      setIsSubmitting(false);
      setErrorMessage(err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Transfer execution failed.');
    }
  };

  const handleSetQuickPercentage = (ratio: number) => {
    if (!sourceAccount || sourceAccount.balancePaisa <= 0) return;
    const targetPaisa = Math.floor(sourceAccount.balancePaisa * ratio);
    setAmountRupees(paisaToRupees(targetPaisa).toString());
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4">
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Internal Fund Transfer</div>
              <div className="text-[11px] text-slate-500">
                Move liquid funds between company accounts with double-entry audit
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Account Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* From Account */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <span>From (Source Account):</span>
              </label>
              <select
                value={fromAccountId}
                onChange={(e) => setFromAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] cursor-pointer"
              >
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatPKR(a.balancePaisa)})
                  </option>
                ))}
              </select>
              {sourceAccount && (
                <div className="text-[11px] text-slate-500 flex justify-between">
                  <span>Available Liquidity:</span>
                  <strong className="text-slate-900 font-mono font-bold">
                    {formatPKR(sourceAccount.balancePaisa)}
                  </strong>
                </div>
              )}
            </div>

            {/* To Account */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <span>To (Destination Account):</span>
              </label>
              <select
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] cursor-pointer"
              >
                {activeAccounts
                  .filter((a) => a.id !== fromAccountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatPKR(a.balancePaisa)})
                    </option>
                  ))}
              </select>
              {destAccount && (
                <div className="text-[11px] text-slate-500 flex justify-between">
                  <span>Current Balance:</span>
                  <strong className="text-slate-900 font-mono font-bold">
                    {formatPKR(destAccount.balancePaisa)}
                  </strong>
                </div>
              )}
            </div>
          </div>

          {/* Amount Input & Quick Chips */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">Transfer Amount (PKR):</label>
              {sourceAccount && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSetQuickPercentage(0.25)}
                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    25%
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetQuickPercentage(0.5)}
                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetQuickPercentage(1.0)}
                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    Max (100%)
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                PKR
              </span>
              <input
                type="number"
                placeholder="0.00"
                min="1"
                step="any"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                className="w-full pl-12 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
                required
              />
            </div>
          </div>

          {/* Transfer Reason Presets */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700">Transfer Purpose / Reason:</label>
            <div className="flex items-center gap-2 flex-wrap text-xs">
              {!isCustomReason ? (
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] cursor-pointer"
                >
                  {PRESET_TRANSFER_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="Enter custom transfer justification..."
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
                  required
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsCustomReason(!isCustomReason)}
              className="text-[11px] font-semibold text-[#9D2558] hover:underline cursor-pointer"
            >
              {isCustomReason ? '← Select from presets' : '+ Write custom justification'}
            </button>
          </div>

          {/* Operator Actor */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Authorized Operator / Actor:</label>
            <select
              value={actor}
              onChange={(e) => setActor(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] cursor-pointer"
            >
              <option value="Finance Controller">Finance Controller (Super Administrator)</option>
              <option value="Treasury Operations">Treasury Operations Desk</option>
              <option value="Commercial Director">Commercial Director</option>
            </select>
          </div>

          {/* Live Impact Projection Box */}
          {amountPaisa > 0 && sourceAccount && destAccount && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>Projected Double-Entry Impact:</span>
                <span className="font-mono text-[#9D2558] font-bold">{formatPKR(amountPaisa)}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <span className="text-slate-400 block font-medium">Source Account (Credit -):</span>
                  <span className="font-bold text-slate-800">{sourceAccount.name}</span>
                  <div className="font-mono text-rose-700 mt-1">
                    {formatPKR(sourceAccount.balancePaisa)} → {formatPKR(projectedSourceBalance)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <span className="text-slate-400 block font-medium">Destination Account (Debit +):</span>
                  <span className="font-bold text-slate-800">{destAccount.name}</span>
                  <div className="font-mono text-emerald-700 mt-1">
                    {formatPKR(destAccount.balancePaisa)} → {formatPKR(projectedDestBalance)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span>Non-revenue asset movement. Does not affect subscription earnings or expenses.</span>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !validation.isValid}
              className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-sm flex items-center gap-1.5 cursor-pointer transition-opacity ${
                validation.isValid && !isSubmitting
                  ? 'bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95'
                  : 'bg-slate-300 cursor-not-allowed'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>{isSubmitting ? 'Transferring...' : 'Execute Fund Transfer'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
