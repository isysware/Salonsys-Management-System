import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';

export const ReportTypeSchema = z.enum([
  'REVENUE_INVOICES_TAX', 'COLLECTIONS_ADVANCES_REFUNDS',
  'SUBSCRIPTIONS_RENEWALS_RETENTION', 'TENANT_GROWTH_PLAN_PERFORMANCE',
  'PAYMENT_ACCOUNTS_TRANSFERS',
]);
export const ReportQuerySchema = z.object({
  preset: z.enum(['TODAY', 'THIS_MONTH', 'CUSTOM']).default('THIS_MONTH'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  tenantId: z.string().uuid().optional(), planCode: z.string().trim().max(40).optional(),
  status: z.string().trim().max(40).optional(), accountId: z.string().uuid().optional(),
  paymentMethod: z.string().trim().max(40).optional(), transactionType: z.string().trim().max(40).optional(),
  syncStatus: z.string().trim().max(40).optional(), page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).superRefine((v, ctx) => {
  if (v.preset === 'CUSTOM' && (!v.startDate || !v.endDate)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Custom reports require startDate and endDate.' });
  if (v.startDate && v.endDate && v.startDate > v.endDate) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'startDate cannot be after endDate.' });
});
export type ReportQuery = z.infer<typeof ReportQuerySchema>;

function dateWindow(q: ReportQuery) {
  if (q.startDate && q.endDate) return { start: new Date(`${q.startDate}T00:00:00.000Z`), end: new Date(`${q.endDate}T23:59:59.999Z`), startDate: q.startDate, endDate: q.endDate };
  const now = new Date(); const iso = now.toISOString().slice(0, 10);
  if (q.preset === 'TODAY') return { start: new Date(`${iso}T00:00:00.000Z`), end: new Date(`${iso}T23:59:59.999Z`), startDate: iso, endDate: iso };
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  return { start, end, startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}
const money = (v: bigint) => { const sign = v < 0n ? '-' : ''; const absolute = v < 0n ? -v : v; const whole = (absolute / 100n).toString(); const fraction = (absolute % 100n).toString().padStart(2, '0'); return `PKR ${sign}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`; };
const add = (a: bigint, b: bigint) => a + b;
function meta(asOfDate: string, invariants: string[]) { return { source: 'POSTGRESQL' as const, calculatedAt: new Date().toISOString(), timezone: 'Asia/Karachi', currency: 'PKR' as const, asOfDate, invariants }; }
function page<T>(rows: T[], q: ReportQuery) { const total = rows.length; const start = (q.page - 1) * q.pageSize; return { rows: rows.slice(start, start + q.pageSize), pagination: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) } }; }

export async function buildReport(prisma: PrismaClient, type: z.infer<typeof ReportTypeSchema>, q: ReportQuery) {
  const w = dateWindow(q);
  if (type === 'REVENUE_INVOICES_TAX') {
    const invoices = await prisma.invoice.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), ...(q.status ? { status: q.status as never } : {}), ...(q.transactionType ? { purpose: q.transactionType as never } : {}), issueDate: { gte: w.start, lte: w.end } }, include: { tenant: true }, orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }] });
    const active = invoices.filter((i) => i.status !== 'VOIDED'); let net = 0n, gross = 0n, tax = 0n, outstanding = 0n;
    const rows = invoices.map((i) => { const n = i.grossTotalPaisa - i.taxPaisa - i.creditNotesTotalPaisa; if (i.status !== 'VOIDED') { net += n; gross += i.grossTotalPaisa; tax += i.taxPaisa; outstanding += i.outstandingPaisa; } return { id: i.id, invoiceNumber: i.invoiceNumber, salon: i.tenant.name, invoiceDate: i.issueDate.toISOString().slice(0, 10), type: i.purpose, net: money(n), tax: money(i.taxPaisa), gross: money(i.grossTotalPaisa), paid: money(i.paidAmountPaisa), outstanding: money(i.outstandingPaisa), status: i.status }; });
    return { reportType: type, summaries: [{ label: 'Net Billed Charges', value: money(net) }, { label: 'Gross Billed', value: money(gross) }, { label: 'Tax Charged', value: money(tax) }, { label: 'Outstanding', value: money(outstanding) }], ...page(rows, q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['Non-voided gross = sum Invoice.grossTotalPaisa', 'Outstanding uses persisted invoice outstanding and excludes voided invoices', 'Tax is charged, not remitted', 'Recognized revenue is unsupported']) };
  }
  if (type === 'COLLECTIONS_ADVANCES_REFUNDS') {
    const [payments, refunds, reversals, advances] = await Promise.all([
      prisma.payment.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), ...(q.accountId ? { accountId: q.accountId } : {}), ...(q.paymentMethod ? { method: q.paymentMethod as never } : {}), paymentDate: { gte: w.start, lte: w.end } }, include: { tenant: true, account: true } }),
      prisma.refundRecord.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), refundDate: { gte: w.start, lte: w.end } }, include: { tenant: true, account: true } }),
      prisma.paymentReversal.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), reversedDate: { gte: w.start, lte: w.end } }, include: { tenant: true, account: true } }),
      prisma.customerAdvanceEntry.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), entryDate: { gte: w.start, lte: w.end } }, include: { tenant: true } }),
    ]);
    const rows = [...payments.filter((p) => !q.transactionType || q.transactionType === 'PAYMENT').map((p) => ({ id: p.id, date: p.paymentDate.toISOString().slice(0, 10), reference: p.receiptNumber, salon: p.tenant.name, transactionType: p.isAdvanceDeposit ? 'ADVANCE_DEPOSIT' : 'PAYMENT', methodAccount: `${p.method} / ${p.account.name}`, moneyIn: p.status === 'CLEARED' ? money(p.amountPaisa) : money(0n), moneyOut: money(p.refundedAmountPaisa), status: p.status })), ...refunds.map((r) => ({ id: r.id, date: r.refundDate.toISOString().slice(0, 10), reference: r.refundNumber, salon: r.tenant.name, transactionType: 'REFUND', methodAccount: r.account.name, moneyIn: money(0n), moneyOut: r.status === 'DISBURSED' ? money(r.amountPaisa) : money(0n), status: r.status })), ...reversals.map((r) => ({ id: r.id, date: r.reversedDate.toISOString().slice(0, 10), reference: r.reversalNumber, salon: r.tenant.name, transactionType: 'REVERSAL', methodAccount: r.account.name, moneyIn: money(0n), moneyOut: money(r.amountPaisa), status: 'REVERSED' })), ...advances.filter((a) => a.entryType !== 'CONSUMPTION').map((a) => ({ id: a.id, date: a.entryDate.toISOString().slice(0, 10), reference: a.id, salon: a.tenant.name, transactionType: `ADVANCE_${a.entryType}`, methodAccount: 'Customer Khata', moneyIn: a.entryType === 'DEPOSIT' ? money(a.amountPaisa) : money(0n), moneyOut: a.entryType !== 'DEPOSIT' ? money(a.amountPaisa) : money(0n), status: 'POSTED' }))];
    let cleared = 0n, refundTotal = 0n, reversalTotal = 0n; payments.forEach((p) => { if (p.status === 'CLEARED') cleared += p.amountPaisa; }); refunds.forEach((r) => { if (r.status === 'DISBURSED') refundTotal += r.amountPaisa; }); reversals.forEach((r) => { reversalTotal += r.amountPaisa; });
    return { reportType: type, summaries: [{ label: 'Cleared Collections', value: money(cleared) }, { label: 'Refunds', value: money(refundTotal) }, { label: 'Reversals', value: money(reversalTotal) }, { label: 'Net Collections', value: money(cleared - refundTotal - reversalTotal) }], ...page(rows.sort((a, b) => b.date.localeCompare(a.date)), q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['Only CLEARED payments count as receipts', 'Advance consumption is excluded from receipt rows', 'Refunds and reversals are separate outflows', 'Customer advances are not revenue']) };
  }
  if (type === 'SUBSCRIPTIONS_RENEWALS_RETENTION') {
    const subs = await prisma.subscription.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), ...(q.planCode ? { planCode: q.planCode } : {}), ...(q.status ? { status: q.status as never } : {}) }, include: { tenant: true, contractSnapshot: true }, orderBy: { currentPeriodEnd: 'asc' } });
    const active = subs.filter((s) => ['ACTIVE', 'TRIALING', 'GRACE'].includes(s.status)); const atRisk = subs.filter((s) => ['GRACE', 'PAST_DUE', 'SUSPENDED'].includes(s.status)); let mrr = 0n; active.forEach((s) => { mrr += s.customBasePricePaisa ?? s.contractMonthlyPaisa; });
    const rows = subs.map((s) => ({ id: s.id, salon: s.tenant.name, plan: s.planCode, version: s.planVersionId, status: s.status, currentPeriod: `${s.currentPeriodStart.toISOString().slice(0, 10)} – ${s.currentPeriodEnd.toISOString().slice(0, 10)}`, nextRenewal: s.currentPeriodEnd.toISOString().slice(0, 10), monthlyContractValue: money(s.customBasePricePaisa ?? s.contractMonthlyPaisa) }));
    return { reportType: type, summaries: [{ label: 'Active Subscriptions', value: active.length }, { label: 'Current Monthly Contract Run-Rate', value: money(mrr) }, { label: 'Upcoming Renewals', value: subs.filter((s) => s.currentPeriodEnd >= w.start && s.currentPeriodEnd <= w.end).length }, { label: 'At-Risk Subscriptions', value: atRisk.length }], ...page(rows, q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['MRR is contract run-rate, not earned revenue', 'Active includes ACTIVE, TRIALING and GRACE', 'Historical churn and ARR are not fabricated']) };
  }
  if (type === 'TENANT_GROWTH_PLAN_PERFORMANCE') {
    const tenants = await prisma.tenant.findMany({ where: { ...(q.tenantId ? { id: q.tenantId } : {}), ...(q.status ? { status: q.status as never } : {}), ...(q.planCode ? { contractPlanCode: q.planCode } : {}) }, include: { branches: true, contractPlanVersion: true, subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 }, externalAppMapping: true }, orderBy: { createdAt: 'desc' } });
    const rows = tenants.map((t) => ({ id: t.id, salon: t.name, createdDate: t.createdAt.toISOString().slice(0, 10), plan: t.contractPlanCode, planVersion: t.contractPlanVersion.versionNumber, subscriptionStatus: t.subscriptions[0]?.status ?? 'NONE', branchCount: t.branches.filter((b) => b.isActive).length, syncStatus: t.externalAppMapping?.syncStatus ?? 'NOT_CONFIGURED' }));
    const opening = tenants.filter((t) => t.createdAt < w.start && ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED'].includes(t.status)).length; const created = tenants.filter((t) => t.createdAt >= w.start && t.createdAt <= w.end).length; const closed = tenants.filter((t) => t.cancelledAt && t.cancelledAt >= w.start && t.cancelledAt <= w.end).length; const closing = tenants.filter((t) => ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED'].includes(t.status)).length;
    return { reportType: type, summaries: [{ label: 'Opening Active Salons', value: opening }, { label: 'New Salons', value: created }, { label: 'Closed/Cancelled Salons', value: closed }, { label: 'Closing Active Salons', value: closing }], ...page(rows, q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['Current status is sourced from Tenant', 'Opening count is only a supported snapshot approximation', 'Operational customer/staff data is not queried']) };
  }
  const accounts = await prisma.paymentAccount.findMany({ where: q.accountId ? { id: q.accountId } : {}, include: { ledgerEntries: { where: { postedAt: { gte: w.start, lte: w.end }, ...(q.transactionType ? { referenceType: q.transactionType as never } : {}) }, orderBy: [{ postedAt: 'asc' }, { createdAt: 'asc' }] } } });
  const methodReferenceIds = q.paymentMethod ? new Set((await Promise.all([
    prisma.payment.findMany({ where: { method: q.paymentMethod as never, ...(q.accountId ? { accountId: q.accountId } : {}) }, select: { id: true } }),
    prisma.refundRecord.findMany({ where: { accountId: q.accountId || undefined, payment: { method: q.paymentMethod as never } }, select: { id: true } }),
    prisma.paymentReversal.findMany({ where: { accountId: q.accountId || undefined, payment: { method: q.paymentMethod as never } }, select: { id: true } }),
  ])).flatMap((items) => items.map((item) => item.id))) : null;
  const rows: Array<Record<string, unknown> & { id: string }> = []; let opening = 0n, debit = 0n, credit = 0n;
  for (const account of accounts) {
    const beforeEntries = await prisma.accountLedgerEntry.findMany({ where: { accountId: account.id, postedAt: { lt: w.start } }, select: { entryType: true, amountPaisa: true, referenceId: true } });
    let running = account.openingBalancePaisa;
    for (const before of beforeEntries) { if (methodReferenceIds && !methodReferenceIds.has(before.referenceId)) continue; running += before.entryType === 'DEBIT' ? before.amountPaisa : -before.amountPaisa; }
    opening += running;
    for (const e of account.ledgerEntries) {
      if (methodReferenceIds && !methodReferenceIds.has(e.referenceId)) continue;
      if (e.entryType === 'DEBIT') { debit += e.amountPaisa; running += e.amountPaisa; } else { credit += e.amountPaisa; running -= e.amountPaisa; }
      rows.push({ id: e.id, date: e.postedAt.toISOString().slice(0, 10), account: account.name, reference: e.referenceId, entryType: e.referenceType, debit: e.entryType === 'DEBIT' ? money(e.amountPaisa) : money(0n), credit: e.entryType === 'CREDIT' ? money(e.amountPaisa) : money(0n), runningBalance: money(running) });
    }
  }
  const transfers = await prisma.internalAccountTransfer.count({ where: { transferredAt: { gte: w.start, lte: w.end }, ...(q.accountId ? { OR: [{ fromAccountId: q.accountId }, { toAccountId: q.accountId }] } : {}) } });
  return { reportType: type, summaries: [{ label: 'Opening Balance', value: money(opening) }, { label: 'Money In', value: money(debit) }, { label: 'Money Out', value: money(credit) }, { label: 'Closing Balance', value: money(opening + debit - credit) }], ...page(rows, q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['DEBIT = money in and CREDIT = money out', 'Closing = opening + debits - credits', `Internal transfers are excluded from revenue; ${transfers} transfer records are separately present`]) };
}
