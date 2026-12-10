/**
 * SalonSys SaaS Platform Portal — Deactivate / Activate Account Modal
 * 
 * Safeguarded toggle for payment accounts:
 * - Prevents deactivating the only active bank account
 * - Advises if non-zero balance is held
 * - Preserves historical transaction audit records
 */

import React, { useState } from 'react';
import {
  X,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Power,
  RotateCcw,
} from 'lucide-react';
import { usePlatformStore } from '../../../store/PlatformStore';
import { accountsApi } from '../../../api/finance';
import { ApiError } from '../../../api/client';
import { PaymentAccount } from '../../../domain/types';
import { formatPKR } from '../../../domain/calculations/money';

export interface DeactivateAccountModalProps {
  account: PaymentAccount | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function DeactivateAccountModal({
  account,
  isOpen,
  onClose,
  onSuccess,
}: DeactivateAccountModalProps) {
  const { state, dispatch } = usePlatformStore();
  const [reason, setReason] = useState<string>('');
  const [actor, setActor] = useState<string>('Finance Controller');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen || !account) return null;

  const isDeactivating = account.isActive;

  // Check if this is the only active bank
  const otherActiveBanks = state.accounts.filter(
    (a) => a.id !== account.id && a.isActive && a.type === 'BANK'
  );
  const isOnlyActiveBank = isDeactivating && account.type === 'BANK' && otherActiveBanks.length === 0;

  const handleToggle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (isOnlyActiveBank) {
      setErrorMessage('Cannot deactivate the only active bank account. Add or activate another bank account first.');
      return;
    }

    try {
      if (account.isActive) {
        await accountsApi.deactivate(account.id);
      } else {
        await accountsApi.update(account.id, { isActive: true });
      }

      if (onSuccess) onSuccess();
      onClose();
    } catch (err: unknown) {
      setErrorMessage(err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Operation failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
              isDeactivating ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
            }`}>
              <Power className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">
                {isDeactivating ? 'Deactivate Payment Account' : 'Reactivate Payment Account'}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">{account.name}</div>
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

        {/* Body */}
        <form onSubmit={handleToggle} className="p-6 space-y-4 text-xs">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isOnlyActiveBank && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-rose-800">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                <span>Safeguard Constraint</span>
              </div>
              <p className="text-[11px] text-rose-700 leading-relaxed">
                {account.name} is the only active bank account on the platform. The SaaS billing engine requires at
                least one active bank account to receive client subscription remittances.
              </p>
            </div>
          )}

          {isDeactivating && !isOnlyActiveBank && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Deactivation Notice</span>
              </div>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                Deactivating this account will hide it from active payment collection options and fund transfers.
                {account.balancePaisa > 0 && (
                  <>
                    {' '}It currently holds a liquid balance of{' '}
                    <strong className="font-mono font-bold">{formatPKR(account.balancePaisa)}</strong>. All historical
                    ledger entries will remain fully preserved.
                  </>
                )}
              </p>
            </div>
          )}

          {!isDeactivating && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Reactivation</span>
              </div>
              <p className="text-[11px] text-emerald-800 leading-relaxed">
                Reactivating {account.name} will restore it to the active receiving account directory for client payment
                proofs and internal fund transfers.
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="font-bold text-slate-700">Reason / Justification Note:</label>
            <input
              type="text"
              placeholder={isDeactivating ? 'e.g. Account closed, migrated to new branch' : 'e.g. Resumed operations'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isOnlyActiveBank}
              className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition-opacity cursor-pointer ${
                isOnlyActiveBank
                  ? 'bg-slate-300 cursor-not-allowed'
                  : isDeactivating
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isDeactivating ? 'Confirm Deactivation' : 'Confirm Reactivation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
