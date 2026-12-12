import { ArrowRight, Building2, CreditCard, Receipt, Repeat2, WalletCards } from 'lucide-react';
import { Link } from 'react-router-dom';

const reports = [
  { path: '/reports/revenue-invoices-tax', title: 'Revenue, Invoices & Tax', description: 'Billed charges, invoice status, tax charged and outstanding balances.', icon: Receipt },
  { path: '/reports/collections-advances-refunds', title: 'Collections, Advances & Refunds', description: 'Cleared collections, customer advances, refunds and reversals.', icon: WalletCards },
  { path: '/reports/subscriptions-renewals-retention', title: 'Subscriptions, Renewals & Retention', description: 'Contract run-rate, renewal pipeline and subscription health.', icon: Repeat2 },
  { path: '/reports/tenant-growth-plan-performance', title: 'Salon Growth & Plan Performance', description: 'Tenant growth, plans, branches and integration status.', icon: Building2 },
  { path: '/reports/payment-accounts-transfers', title: 'Payment Accounts & Transfers', description: 'Account balances, ledger movement and internal transfers.', icon: CreditCard },
];

export function ReportsCenterPage() {
  return <div className="w-full min-w-0 space-y-6 pb-12"><header><div className="text-xs font-bold uppercase tracking-wider text-[#9D2558]">Business reporting</div><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Reports &amp; Analytics</h1><p className="mt-1 text-sm text-slate-500">Five focused, read-only reports for the SaaS business portal.</p></header><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{reports.map(({ path, title, description, icon: Icon }) => <Link key={path} to={path} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#9D2558]/40"><div className="flex items-start justify-between"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#9D2558]/10 text-[#9D2558]"><Icon className="h-5 w-5" /></div><ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:text-[#9D2558]" /></div><h2 className="mt-4 text-sm font-bold text-slate-900">{title}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p><div className="mt-4 text-xs font-bold text-[#9D2558]">Open report</div></Link>)}</div></div>;
}
