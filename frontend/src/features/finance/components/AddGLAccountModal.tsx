/**
 * SalonSys SaaS Platform Portal — Add Custom GL Account Modal
 *
 * Allows finance administrators to create custom GL accounts
 * while strictly enforcing Chart of Accounts constraints and validation rules.
 */

import React, { useState } from 'react';
import {
  BookOpen,
  X,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import {
  GLAccountCategory,
  GLAccountSubCategory,
  NormalBalance,
} from '../../../domain/types';
import { GL_CATEGORY_META } from '../../../domain/constants/chartOfAccounts';

export interface AddGLAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: {
    code: string;
    name: string;
    category: GLAccountCategory;
    subCategory: GLAccountSubCategory;
    normalBalance: NormalBalance;
    description: string;
    actor?: string;
  }) => void;
}

const CATEGORY_SUBCATEGORIES: Record<
  GLAccountCategory,
  { value: GLAccountSubCategory; label: string; defaultNormal: NormalBalance }[]
> = {
  ASSET: [
    { value: 'CASH_AND_BANK', label: 'Cash & Bank Liquid Asset', defaultNormal: 'DEBIT' },
    { value: 'ACCOUNTS_RECEIVABLE', label: 'Accounts Receivable (Trade Debtors)', defaultNormal: 'DEBIT' },
    { value: 'OTHER_CURRENT_ASSET', label: 'Other Current Asset / Prepaid', defaultNormal: 'DEBIT' },
  ],
  LIABILITY: [
    { value: 'ACCOUNTS_PAYABLE', label: 'Accounts Payable (Trade Creditors)', defaultNormal: 'CREDIT' },
    { value: 'CUSTOMER_ADVANCE', label: 'Customer Advances & Deposits Held', defaultNormal: 'CREDIT' },
    { value: 'DEFERRED_REVENUE', label: 'Deferred SaaS Subscription Revenue', defaultNormal: 'CREDIT' },
    { value: 'TAX_PAYABLE', label: 'Sales Tax & Withholding Tax Payable', defaultNormal: 'CREDIT' },
  ],
  EQUITY: [
    { value: 'CONTRIBUTED_CAPITAL', label: "Owner's Contributed Capital", defaultNormal: 'CREDIT' },
    { value: 'RETAINED_EARNINGS', label: 'Retained Earnings & Reserves', defaultNormal: 'CREDIT' },
  ],
  REVENUE: [
    { value: 'OPERATING_REVENUE', label: 'Operating SaaS Revenue', defaultNormal: 'CREDIT' },
    { value: 'CONTRA_REVENUE', label: 'Contra-Revenue (Discounts / Adjustments)', defaultNormal: 'DEBIT' },
  ],
  EXPENSE: [
    { value: 'OPERATING_EXPENSE', label: 'Operating Expenditure (OPEX)', defaultNormal: 'DEBIT' },
  ],
};

export function AddGLAccountModal({
  isOpen,
  onClose,
  onSave,
}: AddGLAccountModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GLAccountCategory>('EXPENSE');
  const [subCategory, setSubCategory] = useState<GLAccountSubCategory>('OPERATING_EXPENSE');
  const [normalBalance, setNormalBalance] = useState<NormalBalance>('DEBIT');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCategoryChange = (newCat: GLAccountCategory) => {
    setCategory(newCat);
    const availableSubs = CATEGORY_SUBCATEGORIES[newCat];
    if (availableSubs && availableSubs.length > 0) {
      setSubCategory(availableSubs[0].value);
      setNormalBalance(availableSubs[0].defaultNormal);
    }
  };

  const handleSubCategoryChange = (newSub: GLAccountSubCategory) => {
    setSubCategory(newSub);
    const subObj = CATEGORY_SUBCATEGORIES[category].find((s) => s.value === newSub);
    if (subObj) {
      setNormalBalance(subObj.defaultNormal);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!code || !code.trim()) {
      setError('Please provide a unique 4-digit GL account code.');
      return;
    }
    if (!name || name.trim().length < 3) {
      setError('Account title must be at least 3 characters.');
      return;
    }

    try {
      onSave({
        code: code.trim(),
        name: name.trim(),
        category,
        subCategory,
        normalBalance,
        description: description.trim(),
        actor: 'Super Administrator',
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to create GL account.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-rose-50 to-pink-50/50 border-b border-rose-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center font-bold shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Add Custom GL Account
              </h3>
              <p className="text-xs text-rose-800">
                Create a new ledger account in the General Chart of Accounts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-white/80 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Account Category & Code */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Account Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as GLAccountCategory)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
              >
                <option value="ASSET">Asset (1000s)</option>
                <option value="LIABILITY">Liability (2000s)</option>
                <option value="EQUITY">Equity (3000s)</option>
                <option value="REVENUE">Revenue (4000s)</option>
                <option value="EXPENSE">Expense (5000s)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Account Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. 5100 or 1250"
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
              />
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Standard range: {GL_CATEGORY_META[category].codeRange}
              </span>
            </div>
          </div>

          {/* Sub-Category & Normal Balance */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Sub-Classification <span className="text-rose-500">*</span>
              </label>
              <select
                value={subCategory}
                onChange={(e) => handleSubCategoryChange(e.target.value as GLAccountSubCategory)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
              >
                {CATEGORY_SUBCATEGORIES[category].map((sub) => (
                  <option key={sub.value} value={sub.value}>
                    {sub.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Normal Balance <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNormalBalance('DEBIT')}
                  className={`text-xs py-2 px-3 rounded-xl font-bold border transition-all cursor-pointer ${
                    normalBalance === 'DEBIT'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  DEBIT (Dr)
                </button>
                <button
                  type="button"
                  onClick={() => setNormalBalance('CREDIT')}
                  className={`text-xs py-2 px-3 rounded-xl font-bold border transition-all cursor-pointer ${
                    normalBalance === 'CREDIT'
                      ? 'bg-amber-50 text-amber-700 border-amber-300 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  CREDIT (Cr)
                </button>
              </div>
            </div>
          </div>

          {/* Account Title */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Account Title / Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Beauty Creator Sponsorships & Influencer PR"
              className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Audit Scope & Accounting Notes
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Commercial description explaining when this GL account is debited or credited..."
              className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
            />
          </div>

          {/* System Protection Warning */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Standard Double-Entry Posting</span>
            </div>
            <p>
              Custom GL accounts integrate seamlessly into the double-entry journal and trial balance. They can be updated or retired anytime without affecting core system control accounts.
            </p>
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!code.trim() || name.trim().length < 3}
              className="px-5 py-2.5 rounded-xl bg-[#9D2558] hover:bg-[#801D48] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md shadow-[#9D2558]/20 transition-all flex items-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>Create GL Account</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
