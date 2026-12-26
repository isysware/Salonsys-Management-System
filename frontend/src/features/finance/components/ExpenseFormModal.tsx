/**
 * SalonSys SaaS Platform Portal — Create / Edit Company Expense Modal
 *
 * Implements expense creation across all 3 standard SaaS workflows:
 * 1. Draft Expense: Staged for review; no financial impact.
 * 2. Approved (Unpaid Bill): Incurred operating liability; recorded in accounts payable.
 * 3. Record & Pay Immediately: Cash disbursed directly from selected liquid asset account.
 */

import React, { useState, useEffect } from 'react';
import {
  TrendingDown,
  X,
  AlertTriangle,
  Receipt,
  CheckCircle2,
  Calendar,
  Building2,
  CreditCard,
  Tag,
  ShieldCheck,
} from 'lucide-react';
import {
  CompanyExpense,
  ExpenseCategory,
  ExpenseStatus,
  PaymentAccount,
} from '../../../domain/types';
import { formatPKR, parsePKRInput } from '../../../domain/calculations/money';
import {
  EXPENSE_CATEGORIES,
  getExpenseCategoryMeta,
  validateExpenseInput,
} from '../../../domain/calculations/companyExpenses';

export interface ExpenseFormModalProps {
  editExpense?: CompanyExpense | null;
  accounts: PaymentAccount[];
  isOpen: boolean;
  onClose: () => void;
  onCreate: (payload: {
    category: ExpenseCategory;
    payee: string;
    amountPaisa: number;
    description: string;
    expenseDate: string;
    dueDate?: string;
    referenceNumber?: string;
    status: 'DRAFT' | 'APPROVED' | 'PAID';
    accountId?: string;
    actor: string;
  }) => void;
  onUpdate?: (payload: {
    expenseId: string;
    category?: ExpenseCategory;
    payee?: string;
    amountPaisa?: number;
    description?: string;
    expenseDate?: string;
    dueDate?: string;
    referenceNumber?: string;
    actor: string;
  }) => void;
  simulationDate?: string;
}

const COMMON_PAYEE_SUGGESTIONS = [
  'Cloudways / DigitalOcean Infrastructure',
  'Telenor / Jazz Branded SMS Portal',
  'GitHub & Development Tooling',
  'Nayatel High-Speed Enterprise Fiber',
  'Office Building Management & Rent',
  'Islamabad Electric Supply Company (IESCO)',
  'Meta / Google Ads Marketing',
  'Figma Enterprise Workspace',
];

export function ExpenseFormModal({
  editExpense,
  accounts,
  isOpen,
  onClose,
  onCreate,
  onUpdate,
  simulationDate = '2026-11-02',
}: ExpenseFormModalProps) {
  const isEdit = !!editExpense;

  const [category, setCategory] = useState<ExpenseCategory>('HOSTING');
  const [payee, setPayee] = useState<string>('');
  const [amountRupees, setAmountRupees] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [expenseDate, setExpenseDate] = useState<string>(simulationDate);
  const [dueDate, setDueDate] = useState<string>('');
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [workflowStatus, setWorkflowStatus] = useState<'DRAFT' | 'APPROVED' | 'PAID'>('PAID');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const activeAccounts = accounts.filter((a) => a.isActive);

  useEffect(() => {
    if (isOpen) {
      if (editExpense) {
        setCategory(editExpense.category);
        setPayee(editExpense.payee || editExpense.vendor || '');
        setAmountRupees((editExpense.amountPaisa / 100).toString());
        setDescription(editExpense.description);
        setExpenseDate(editExpense.expenseDate);
        setDueDate(editExpense.dueDate || '');
        setReferenceNumber(editExpense.referenceNumber || '');
        setSelectedAccountId(editExpense.accountId || '');
        setWorkflowStatus(editExpense.status === 'DRAFT' ? 'DRAFT' : 'APPROVED');
      } else {
        setCategory('HOSTING');
        setPayee('');
        setAmountRupees('');
        setDescription('');
        setExpenseDate(simulationDate);
        setDueDate('');
        setReferenceNumber('');
        setWorkflowStatus('PAID');

        // Default to Meezan Bank or first active bank
        const defaultAcc =
          activeAccounts.find((a) => a.id === 'acc-meezan') ||
          activeAccounts.find((a) => a.type === 'BANK') ||
          activeAccounts[0];
        setSelectedAccountId(defaultAcc ? defaultAcc.id : '');
      }
      setError(null);
    }
  }, [isOpen, editExpense, simulationDate]);

  if (!isOpen) return null;

  const parsedPaisa = parsePKRInput(amountRupees);
  const amountPaisa = parsedPaisa !== null && parsedPaisa > 0 ? parsedPaisa : 0;
  const selectedAccount = activeAccounts.find((a) => a.id === selectedAccountId);

  const isInsufficientFunds =
    workflowStatus === 'PAID' && selectedAccount
      ? selectedAccount.balancePaisa < amountPaisa
      : false;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const valResult = validateExpenseInput({
      amountPaisa,
      payee: payee.trim(),
      category,
      description: description.trim(),
      expenseDate,
    });

    if (!valResult.isValid) {
      setError(valResult.error || 'Please correct form fields.');
      return;
    }

    if (workflowStatus === 'PAID') {
      if (!selectedAccount) {
        setError('Please select a valid liquid paying account for immediate disbursement.');
        return;
      }
      if (isInsufficientFunds) {
        setError(`Insufficient funds in ${selectedAccount.name}. Available: ${formatPKR(selectedAccount.balancePaisa)}.`);
        return;
      }
    }

    try {
      if (isEdit && onUpdate && editExpense) {
        onUpdate({
          expenseId: editExpense.id,
          category,
          payee: payee.trim(),
          amountPaisa,
          description: description.trim(),
          expenseDate,
          dueDate: dueDate || undefined,
          referenceNumber: referenceNumber.trim() || undefined,
          actor: 'Super Administrator',
        });
      } else {
        onCreate({
          category,
          payee: payee.trim(),
          amountPaisa,
          description: description.trim(),
          expenseDate,
          dueDate: dueDate || undefined,
          referenceNumber: referenceNumber.trim() || undefined,
          status: workflowStatus,
          accountId: workflowStatus === 'PAID' ? selectedAccount?.id : (selectedAccountId || undefined),
          actor: 'Super Administrator',
        });
      }

      setError(null);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save expense.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-rose-50 via-pink-50/50 to-white border-b border-rose-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#9D2558] text-white flex items-center justify-center font-bold shadow-md shadow-[#9D2558]/20">
              <TrendingDown className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                {isEdit ? 'Edit Company Expense' : 'Record Operating Company Expense'}
              </h3>
              <p className="text-xs text-[#9D2558] font-mono">
                {isEdit ? (editExpense?.expenseNumber || editExpense?.id) : 'SaaS Operating Cost Tracking & Cash Management'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Workflow Mode Tabs (When Creating) */}
          {!isEdit && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Accounting Workflow Mode:
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setWorkflowStatus('PAID')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    workflowStatus === 'PAID'
                      ? 'bg-emerald-50/80 border-emerald-300 ring-2 ring-emerald-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-900">
                    <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Pay Immediately</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Disburses cash & creates CREDIT ledger entry
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkflowStatus('APPROVED')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    workflowStatus === 'APPROVED'
                      ? 'bg-blue-50/80 border-blue-300 ring-2 ring-blue-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-blue-900">
                    <Receipt className="w-3.5 h-3.5 text-blue-600" />
                    <span>Approve Unpaid Bill</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Recognizes liability in Accounts Payable
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkflowStatus('DRAFT')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    workflowStatus === 'DRAFT'
                      ? 'bg-slate-100 border-slate-300 ring-2 ring-slate-400/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-800">
                    <Tag className="w-3.5 h-3.5 text-slate-500" />
                    <span>Save as Draft</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Staged review; zero financial impact
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Form Grid 1: Category & Payee */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Category */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Expense Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] cursor-pointer"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.category} value={c.category}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Payee / Vendor */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Payee / Vendor Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={payee}
                onChange={(e) => {
                  setPayee(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. Cloudways, Nayatel, Landlord"
                className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
              />
            </div>
          </div>

          {/* Payee Quick Suggestions */}
          {!isEdit && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Frequent Payees:</span>
              {COMMON_PAYEE_SUGGESTIONS.slice(0, 4).map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => setPayee(p)}
                  className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  {p.split(' ')[0]}
                </button>
              ))}
            </div>
          )}

          {/* Form Grid 2: Amount, Date, Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Amount */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Amount (PKR) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">PKR</span>
                <input
                  type="text"
                  value={amountRupees}
                  onChange={(e) => {
                    setAmountRupees(e.target.value);
                    setError(null);
                  }}
                  placeholder="0.00"
                  className="w-full text-xs pl-12 pr-3 py-2.5 rounded-xl border border-slate-200 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                />
              </div>
            </div>

            {/* Incurred Date */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Incurred Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
              />
            </div>

            {/* Vendor Bill / Reference # */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Vendor Bill / Ref #
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="e.g. INV-9821, OCT-2026"
                className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
              />
            </div>
          </div>

          {/* Disbursing Account (Shown if Paid Immediately) */}
          {workflowStatus === 'PAID' && (
            <div className="space-y-1.5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Disbursing Account <span className="text-rose-500">*</span></span>
                {selectedAccount && (
                  <span className="text-[11px] font-mono text-slate-500">
                    Liquidity: <strong className={isInsufficientFunds ? 'text-rose-600' : 'text-emerald-700'}>{formatPKR(selectedAccount.balancePaisa)}</strong>
                  </span>
                )}
              </label>
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] cursor-pointer"
              >
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.bankName || acc.type}) — Bal: {formatPKR(acc.balancePaisa)}
                  </option>
                ))}
              </select>
              {isInsufficientFunds && (
                <div className="text-[11px] font-semibold text-rose-600 flex items-center gap-1 mt-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Account has insufficient balance for this expenditure.</span>
                </div>
              )}
            </div>
          )}

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Business Purpose / Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setError(null);
              }}
              placeholder="Detailed justification for this company expense..."
              className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] font-sans"
            />
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-between border-t border-slate-200">
            <div className="text-xs font-mono font-bold text-slate-600">
              Total: <span className="text-[#9D2558]">{formatPKR(amountPaisa)}</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={amountPaisa <= 0 || isInsufficientFunds}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md shadow-[#9D2558]/20 transition-all flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isEdit ? 'Save Changes' : (workflowStatus === 'PAID' ? 'Disburse & Record Expense' : 'Create Expense Record')}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
