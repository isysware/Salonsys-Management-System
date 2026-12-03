/**
 * SalonSys SaaS Platform Portal — Account Creation & Editing Modal
 * 
 * Manages PaymentAccount master records with accounting safeguards:
 * - Opening balance is strictly recorded at creation and cannot be arbitrarily edited
 * - Live balance moves exclusively through double-entry ledger transactions
 * - Account identifiers are kept masked
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Landmark,
  Wallet,
  Coins,
  ShieldCheck,
  AlertTriangle,
  Info,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { usePlatformStore } from '../../../store/PlatformStore';
import { PaymentAccount, AccountType } from '../../../domain/types';
import {
  parsePKRInput,
  formatPKR,
  paisaToRupees,
} from '../../../domain/calculations/money';
import { getAccountTypeLabel } from '../../../domain/calculations/accountLedger';

export interface AccountFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  accountToEdit?: PaymentAccount | null;
  onSuccess?: () => void;
}

export function AccountFormModal({
  isOpen,
  onClose,
  accountToEdit,
  onSuccess,
}: AccountFormModalProps) {
  const { state, dispatch } = usePlatformStore();
  const isEditMode = Boolean(accountToEdit);

  // Form State
  const [name, setName] = useState<string>('');
  const [type, setType] = useState<AccountType>('BANK');
  const [bankName, setBankName] = useState<string>('');
  const [accountNumberMasked, setAccountNumberMasked] = useState<string>('');
  const [openingBalanceRupees, setOpeningBalanceRupees] = useState<string>('0');
  const [actor, setActor] = useState<string>('Finance Controller');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (accountToEdit) {
      setName(accountToEdit.name);
      setType(accountToEdit.type);
      setBankName(accountToEdit.bankName || '');
      setAccountNumberMasked(accountToEdit.accountNumberMasked);
      setOpeningBalanceRupees(paisaToRupees(accountToEdit.openingBalancePaisa).toString());
    } else {
      setName('');
      setType('BANK');
      setBankName('');
      setAccountNumberMasked('');
      setOpeningBalanceRupees('0');
    }
    setErrorMessage(null);
  }, [accountToEdit, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = name.trim();
    const trimmedNumber = accountNumberMasked.trim();
    const trimmedBank = bankName.trim();

    if (!trimmedName || trimmedName.length < 3) {
      setErrorMessage('Account Title/Name must be at least 3 characters.');
      return;
    }
    if (!trimmedNumber || trimmedNumber.length < 3) {
      setErrorMessage('Masked account number or identifier is required (e.g. MEZN-****-9481).');
      return;
    }

    try {
      if (isEditMode && accountToEdit) {
        dispatch({
          type: 'UPDATE_PAYMENT_ACCOUNT',
          payload: {
            accountId: accountToEdit.id,
            name: trimmedName,
            accountNumberMasked: trimmedNumber,
            bankName: type === 'BANK' ? trimmedBank || undefined : undefined,
            actor,
          },
        });
      } else {
        const parsed = parsePKRInput(openingBalanceRupees);
        if (parsed === null || parsed < 0) {
          setErrorMessage('Please enter a valid non-negative opening balance.');
          return;
        }
        const openingPaisa = parsed;

        dispatch({
          type: 'CREATE_PAYMENT_ACCOUNT',
          payload: {
            name: trimmedName,
            type,
            accountNumberMasked: trimmedNumber,
            bankName: type === 'BANK' ? trimmedBank || undefined : undefined,
            openingBalancePaisa: openingPaisa,
            actor,
          },
        });
      }

      if (onSuccess) onSuccess();
      onClose();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Operation failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
              <Landmark className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">
                {isEditMode ? 'Edit Payment Account' : 'Add New Payment Account'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isEditMode
                  ? 'Update institution and identifier details'
                  : 'Configure an operating bank, cash drawer, or wallet register'}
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

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Account Title */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700">Account Title / Name:</label>
            <input
              type="text"
              placeholder="e.g. Meezan Bank Operations, Petty Cash Float"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
              required
            />
          </div>

          {/* Account Type */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700">Account Classification:</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
              disabled={isEditMode}
              className={`w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] ${
                isEditMode ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <option value="BANK">Bank Account (e.g. Meezan, HBL, Alfalah)</option>
              <option value="CASH">Cash in Hand / Cash Drawer</option>
              <option value="JAZZCASH">JazzCash Merchant Wallet</option>
              <option value="EASYPAISA">EasyPaisa Business Wallet</option>
              <option value="CLEARING">Payment Gateway Clearing Account</option>
              <option value="OTHER">Other Financial Account</option>
            </select>
          </div>

          {/* Bank Name if Type is BANK */}
          {type === 'BANK' && (
            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Bank / Institution Name:</label>
              <input
                type="text"
                placeholder="e.g. Meezan Bank Limited, Habib Bank Limited"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
              />
            </div>
          )}

          {/* Masked Account Number */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700">Masked Account Number / IBAN:</label>
            <input
              type="text"
              placeholder="e.g. MEZN-****-9481, CASH-ISYS-01"
              value={accountNumberMasked}
              onChange={(e) => setAccountNumberMasked(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
              required
            />
            <p className="text-[10px] text-slate-400">
              For privacy and banking compliance, keep intermediate digits masked (e.g. ****).
            </p>
          </div>

          {/* Opening Balance (Only for new accounts) */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 flex items-center justify-between">
              <span>Opening Balance (PKR):</span>
              {isEditMode && (
                <span className="flex items-center gap-1 text-[10px] text-slate-400 font-normal">
                  <Lock className="w-3 h-3" /> Locked after creation
                </span>
              )}
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                PKR
              </span>
              <input
                type="number"
                min="0"
                step="any"
                disabled={isEditMode}
                value={openingBalanceRupees}
                onChange={(e) => setOpeningBalanceRupees(e.target.value)}
                className={`w-full pl-12 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] ${
                  isEditMode ? 'opacity-60 cursor-not-allowed bg-slate-100' : ''
                }`}
                required
              />
            </div>
            {isEditMode && accountToEdit && (
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-amber-700" />
                  <span>Accounting Integrity Rule</span>
                </div>
                <p className="text-[10px] opacity-90 leading-relaxed">
                  Account balances cannot be manually edited. The live balance is currently{' '}
                  <strong className="font-mono font-bold">{formatPKR(accountToEdit.balancePaisa)}</strong>. To alter
                  balances, perform an authorized <strong>Internal Fund Transfer</strong>.
                </p>
              </div>
            )}
          </div>

          {/* Action Buttons */}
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
              className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95 shadow-sm transition-opacity cursor-pointer"
            >
              {isEditMode ? 'Save Changes' : 'Create Payment Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
