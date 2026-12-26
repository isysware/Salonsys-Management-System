import type { AccountLedgerReferenceType, InvoicePurpose, InvoiceStatus, PaymentMethod, PrismaClient, SubscriptionStatus, TenantStatus } from '@prisma/client';
import { z } from 'zod';

export const ReportTypeSchema = z.enum([
  'REVENUE_INVOICES_TAX', 'COLLECTIONS_ADVANCES_REFUNDS',
  'SUBSCRIPTIONS_RENEWALS_RETENTION', 'TENANT_GROWTH_PLAN_PERFORMANCE',
  'PAYMENT_ACCOUNTS_TRANSFERS',
]);
const reportStatuses = [
  'DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOIDED',
  'PENDING', 'TRIALING', 'ACTIVE', 'GRACE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED',
  'CLEARED', 'PENDING_CLEARANCE', 'PARTIALLY_REFUNDED', 'REFUNDED', 'REVERSED',
  'PENDING_APPROVAL', 'DISBURSED', 'REJECTED', 'POSTED',
] as const;
const reportPaymentMethods = ['CASH', 'BANK_TRANSFER', 'JAZZCASH', 'EASYPAISA', 'GATEWAY', 'CHEQUE'] as const;
const invoiceStatuses = ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOIDED'] as const;
const invoicePurposes = ['SETUP_FEE', 'MONTHLY_RENEWAL', 'ANNUAL_SUBSCRIPTION', 'EXTRA_BRANCH', 'CUSTOM_PRORATION', 'ADJUSTMENT', 'FIRST_INVOICE'] as const;
const subscriptionStatuses = ['PENDING', 'TRIALING', 'ACTIVE', 'GRACE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED'] as const;
const tenantStatuses = ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'] as const;
const collectionTransactionTypes = ['PAYMENT', 'ADVANCE_DEPOSIT', 'REFUND', 'REVERSAL', 'ADVANCE_REFUND', 'ADVANCE_REVERSAL_CLAWBACK'] as const;
const ledgerReferenceTypes = ['PAYMENT', 'TRANSFER', 'ADJUSTMENT', 'REVERSAL', 'REFUND'] as const;
const supportedSyncStatuses = ['PENDING', 'SYNCED', 'FAILED', 'NOT_CONFIGURED'] as const;
export const ReportQuerySchema = z.object({
  preset: z.enum(['TODAY', 'THIS_MONTH', 'CUSTOM']).default('THIS_MONTH'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  tenantId: z.string().uuid().optional(), planCode: z.string().trim().max(40).optional(),
  status: z.enum(reportStatuses).optional(), accountId: z.string().uuid().optional(),
  paymentMethod: z.enum(reportPaymentMethods).optional(), transactionType: z.string().trim().max(40).optional(),
  syncStatus: z.string().trim().max(40).optional(), page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).superRefine((v, ctx) => {
  if (v.preset === 'CUSTOM' && (!v.startDate || !v.endDate)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Custom reports require startDate and endDate.' });
  if (v.startDate && v.endDate && v.startDate > v.endDate) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'startDate cannot be after endDate.' });
});
export type ReportQuery = z.infer<typeof ReportQuerySchema>;

export function parseReportQuery(type: z.infer<typeof ReportTypeSchema>, input: unknown): ReportQuery {
  const query = ReportQuerySchema.parse(input);
  const add = (path: string, message: string) => ({ code: z.ZodIssueCode.custom, path: [path], message });
  const issues: z.ZodIssue[] = [];
  if (query.status) {
    const allowed = type === 'REVENUE_INVOICES_TAX' ? invoiceStatuses : type === 'COLLECTIONS_ADVANCES_REFUNDS' ? ['CLEARED', 'PENDING_CLEARANCE', 'PARTIALLY_REFUNDED', 'REFUNDED', 'REVERSED', 'PENDING_APPROVAL', 'DISBURSED', 'POSTED'] : type === 'SUBSCRIPTIONS_RENEWALS_RETENTION' ? subscriptionStatuses : type === 'TENANT_GROWTH_PLAN_PERFORMANCE' ? tenantStatuses : [];
    if (!(allowed as readonly string[]).includes(query.status)) issues.push(add('status', `Status is not supported for ${type}.`));
  }
  if (query.transactionType) {
    const allowed = type === 'REVENUE_INVOICES_TAX' ? invoicePurposes : type === 'COLLECTIONS_ADVANCES_REFUNDS' ? collectionTransactionTypes : type === 'PAYMENT_ACCOUNTS_TRANSFERS' ? ledgerReferenceTypes : [];
    if (!(allowed as readonly string[]).includes(query.transactionType)) issues.push(add('transactionType', `Transaction type is not supported for ${type}.`));
  }
  if (query.paymentMethod && !['COLLECTIONS_ADVANCES_REFUNDS', 'PAYMENT_ACCOUNTS_TRANSFERS'].includes(type)) issues.push(add('paymentMethod', `Payment method is not supported for ${type}.`));
  if (query.accountId && !['COLLECTIONS_ADVANCES_REFUNDS', 'PAYMENT_ACCOUNTS_TRANSFERS'].includes(type)) issues.push(add('accountId', `Account filter is not supported for ${type}.`));
  if (query.planCode && !['SUBSCRIPTIONS_RENEWALS_RETENTION', 'TENANT_GROWTH_PLAN_PERFORMANCE'].includes(type)) issues.push(add('planCode', `Plan filter is not supported for ${type}.`));
  if (query.syncStatus && type !== 'TENANT_GROWTH_PLAN_PERFORMANCE') issues.push(add('syncStatus', `Sync status is not supported for ${type}.`));
  if (query.syncStatus && !(supportedSyncStatuses as readonly string[]).includes(query.syncStatus)) issues.push(add('syncStatus', 'Unsupported sync status.'));
  if (issues.length) throw new z.ZodError(issues);
  return query;
}
function validEnum<T extends string>(value: string | undefined, values: readonly string[]) { return value && values.includes(value) ? value as T : undefined; }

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
    const invoices = await prisma.invoice.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), ...(validEnum<InvoiceStatus>(q.status, invoiceStatuses) ? { status: validEnum<InvoiceStatus>(q.status, invoiceStatuses) } : {}), ...(validEnum<InvoicePurpose>(q.transactionType, invoicePurposes) ? { purpose: validEnum<InvoicePurpose>(q.transactionType, invoicePurposes) } : {}), issueDate: { gte: w.start, lte: w.end } }, include: { tenant: true }, orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }] });
    const active = invoices.filter((i) => i.status !== 'VOIDED'); let net = 0n, gross = 0n, tax = 0n, outstanding = 0n;
    const rows = invoices.map((i) => { const n = i.grossTotalPaisa - i.taxPaisa - i.creditNotesTotalPaisa; if (i.status !== 'VOIDED') { net += n; gross += i.grossTotalPaisa; tax += i.taxPaisa; outstanding += i.outstandingPaisa; } return { id: i.id, publicId: i.publicId, invoiceNumber: i.invoiceNumber, sourceReference: i.invoiceNumber, sourcePath: `/billing/invoices?search=${encodeURIComponent(i.invoiceNumber)}`, salon: i.tenant.name, invoiceDate: i.issueDate.toISOString().slice(0, 10), type: i.purpose, net: money(n), tax: money(i.taxPaisa), gross: money(i.grossTotalPaisa), paid: money(i.paidAmountPaisa), outstanding: money(i.outstandingPaisa), status: i.status }; });
    return { reportType: type, summaries: [{ label: 'Net Billed Charges', value: money(net) }, { label: 'Gross Billed', value: money(gross) }, { label: 'Tax Charged', value: money(tax) }, { label: 'Outstanding', value: money(outstanding) }], ...page(rows, q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['Non-voided gross = sum Invoice.grossTotalPaisa', 'Outstanding uses persisted invoice outstanding and excludes voided invoices', 'Tax is charged, not remitted', 'Recognized revenue is unsupported']) };
  }
  if (type === 'COLLECTIONS_ADVANCES_REFUNDS') {
    const [payments, refunds, reversals, advances] = await Promise.all([
      prisma.payment.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), ...(q.accountId ? { accountId: q.accountId } : {}), ...(q.paymentMethod ? { method: validEnum<PaymentMethod>(q.paymentMethod, reportPaymentMethods) } : {}), paymentDate: { gte: w.start, lte: w.end } }, include: { tenant: true, account: true } }),
      prisma.refundRecord.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), ...(q.accountId ? { accountId: q.accountId } : {}), ...(q.paymentMethod ? { payment: { method: validEnum<PaymentMethod>(q.paymentMethod, reportPaymentMethods) } } : {}), refundDate: { gte: w.start, lte: w.end } }, include: { tenant: true, account: true, payment: { select: { method: true } } } }),
      prisma.paymentReversal.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), ...(q.accountId ? { accountId: q.accountId } : {}), ...(q.paymentMethod ? { payment: { method: validEnum<PaymentMethod>(q.paymentMethod, reportPaymentMethods) } } : {}), reversedDate: { gte: w.start, lte: w.end } }, include: { tenant: true, account: true, payment: { select: { method: true } } } }),
      prisma.customerAdvanceEntry.findMany({ where: { ...(q.tenantId ? { tenantId: q.tenantId } : {}), entryDate: { gte: w.start, lte: w.end } }, include: { tenant: true } }),
    ]);
    type CollectionRow = { id: string; date: string; reference: string; salon: string; transactionType: string; methodAccount: string; status: string; sourceStatus: string; cashIn: bigint; cashOut: bigint; advanceMovement: bigint; method: string | null };
    const rows: CollectionRow[] = [
      ...payments.map((p) => ({ id: p.id, publicId: p.publicId, date: p.paymentDate.toISOString().slice(0, 10), reference: p.receiptNumber, sourceReference: p.receiptNumber, sourcePath: `/billing/invoices?tab=payments&search=${encodeURIComponent(p.receiptNumber)}`, salon: p.tenant.name, transactionType: p.isAdvanceDeposit ? 'ADVANCE_DEPOSIT' : 'PAYMENT', methodAccount: `${p.method} / ${p.account.name}`, status: p.status, sourceStatus: p.status, cashIn: p.status === 'CLEARED' ? p.amountPaisa : 0n, cashOut: 0n, advanceMovement: 0n, method: p.method })),
      ...refunds.map((r) => ({ id: r.id, publicId: r.publicId, date: r.refundDate.toISOString().slice(0, 10), reference: r.refundNumber, sourceReference: r.refundNumber, salon: r.tenant.name, transactionType: 'REFUND', methodAccount: `${r.payment?.method ?? 'UNLINKED'} / ${r.account.name}`, status: r.status === 'DISBURSED' ? 'REFUNDED' : r.status, sourceStatus: r.status, cashIn: 0n, cashOut: r.status === 'DISBURSED' ? r.amountPaisa : 0n, advanceMovement: 0n, method: r.payment?.method ?? null })),
      ...reversals.map((r) => ({ id: r.id, publicId: r.publicId, date: r.reversedDate.toISOString().slice(0, 10), reference: r.reversalNumber, sourceReference: r.reversalNumber, salon: r.tenant.name, transactionType: 'REVERSAL', methodAccount: `${r.payment.method} / ${r.account.name}`, status: 'REVERSED', sourceStatus: 'REVERSED', cashIn: 0n, cashOut: r.amountPaisa, advanceMovement: 0n, method: r.payment.method })),
      ...advances.filter((a) => a.entryType !== 'CONSUMPTION').map((a) => ({ id: a.id, publicId: a.publicId, date: a.entryDate.toISOString().slice(0, 10), reference: a.id, salon: a.tenant.name, transactionType: `ADVANCE_${a.entryType}`, methodAccount: 'Customer Khata', status: 'POSTED', sourceStatus: 'POSTED', cashIn: 0n, cashOut: 0n, advanceMovement: a.entryType === 'DEPOSIT' ? a.amountPaisa : -a.amountPaisa, method: null })),
    ];
    const filtered = rows.filter((row) => (!q.transactionType || row.transactionType === q.transactionType) && (!q.status || row.status === q.status) && (!q.paymentMethod || row.method === q.paymentMethod));
    let cleared = 0n, refundTotal = 0n, reversalTotal = 0n;
    filtered.forEach((row) => { cleared += row.cashIn; if (row.transactionType === 'REFUND') refundTotal += row.cashOut; if (row.transactionType === 'REVERSAL') reversalTotal += row.cashOut; });
    const outputRows = filtered.sort((a, b) => b.date.localeCompare(a.date)).map(({ cashIn, cashOut, advanceMovement, method, sourceStatus, ...row }) => ({ ...row, moneyIn: money(cashIn), moneyOut: money(cashOut), ...(advanceMovement !== 0n ? { advanceMovement: money(advanceMovement) } : {}), ...(sourceStatus !== row.status ? { sourceStatus } : {}) }));
    return { reportType: type, summaries: [{ label: 'Cleared Collections', value: money(cleared) }, { label: 'Refunds', value: money(refundTotal) }, { label: 'Reversals', value: money(reversalTotal) }, { label: 'Net Collections', value: money(cleared - refundTotal - reversalTotal) }], ...page(outputRows, q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['Only CLEARED payment rows count as cash receipts', 'Refunds and reversals are separate linked outflows and payment.refundedAmountPaisa is not counted again', 'Advance ledger movements remain visible as advanceMovement but have zero cash impact because their payment source is already represented or noncash', 'Status filters use report semantics: DISBURSED refunds are REFUNDED rows; reversals are REVERSED; unlinked refunds/reversals are excluded when paymentMethod is requested']) };
  }
  if (type === 'SUBSCRIPTIONS_RENEWALS_RETENTION') {
    const subs = await prisma.subscription.findMany({ where: { AND: [
      ...(q.tenantId ? [{ tenantId: q.tenantId }] : []),
      ...(q.planCode ? [{ planCode: q.planCode }] : []),
      ...(q.status ? [{ status: validEnum<SubscriptionStatus>(q.status, subscriptionStatuses) }] : []),
      { OR: [{ currentPeriodStart: { lte: w.end }, currentPeriodEnd: { gte: w.start } }, { lifecycleHistory: { some: { createdAt: { gte: w.start, lte: w.end } } } }] },
    ] }, include: { tenant: true, contractSnapshot: true, lifecycleHistory: { where: { createdAt: { gte: w.start, lte: w.end } }, orderBy: { createdAt: 'asc' } } }, orderBy: { currentPeriodEnd: 'asc' } });
    const now = new Date(); const currentSnapshot = w.start <= now && now <= w.end;
    const active = currentSnapshot ? subs.filter((s) => ['ACTIVE', 'TRIALING', 'GRACE'].includes(s.status) && s.currentPeriodStart <= now && s.currentPeriodEnd >= now) : [];
    const atRisk = currentSnapshot ? subs.filter((s) => ['GRACE', 'PAST_DUE', 'SUSPENDED'].includes(s.status) && s.currentPeriodStart <= now && s.currentPeriodEnd >= now) : [];
    let mrr = 0n; active.forEach((s) => { mrr += s.customBasePricePaisa ?? s.contractMonthlyPaisa; });
    const rows = subs.map((s) => ({ id: s.id, publicId: s.publicId, salon: s.tenant.name, plan: s.planCode, version: s.planVersionId, status: s.status, currentPeriod: `${s.currentPeriodStart.toISOString().slice(0, 10)} – ${s.currentPeriodEnd.toISOString().slice(0, 10)}`, nextRenewal: s.currentPeriodEnd.toISOString().slice(0, 10), monthlyContractValue: money(s.customBasePricePaisa ?? s.contractMonthlyPaisa) }));
    return { reportType: type, summaries: [{ label: 'Active Subscriptions', value: currentSnapshot ? active.length : 'N/A (historical snapshot unavailable)' }, { label: 'Current Monthly Contract Run-Rate', value: currentSnapshot ? money(mrr) : 'N/A (outside current as-of date)' }, { label: 'Upcoming Renewals', value: subs.filter((s) => s.currentPeriodEnd >= w.start && s.currentPeriodEnd <= w.end).length }, { label: 'At-Risk Subscriptions', value: currentSnapshot ? atRisk.length : 'N/A (historical snapshot unavailable)' }], ...page(rows, q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['Rows are subscriptions whose current period overlaps the selected window or whose persisted lifecycle history has an event in it', 'MRR and at-risk counts are current as-of snapshots only; unavailable for historical/future windows', 'Upcoming renewals use inclusive currentPeriodEnd boundaries', 'Historical churn and ARR are not fabricated']) };
  }
  if (type === 'TENANT_GROWTH_PLAN_PERFORMANCE') {
    const now = new Date(); const currentSnapshot = w.start <= now && now <= w.end;
    const tenants = await prisma.tenant.findMany({ where: { AND: [
      ...(q.tenantId ? [{ id: q.tenantId }] : []),
      ...(q.status ? [{ status: validEnum<TenantStatus>(q.status, tenantStatuses) }] : []),
      ...(q.planCode ? [{ contractPlanCode: q.planCode }] : []),
      ...(q.syncStatus ? [{ externalAppMapping: { syncStatus: q.syncStatus } }] : []),
      ...(currentSnapshot ? [] : [{ OR: [{ createdAt: { gte: w.start, lte: w.end } }, { cancelledAt: { gte: w.start, lte: w.end } }] }]),
    ] }, include: { branches: true, contractPlanVersion: true, subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 }, externalAppMapping: true }, orderBy: { createdAt: 'desc' } });
    const rows = tenants.map((t) => ({ id: t.id, sourceReference: t.id, sourcePath: `/tenants/${t.id}`, salon: t.name, createdDate: t.createdAt.toISOString().slice(0, 10), plan: t.contractPlanCode, planVersion: t.contractPlanVersion.versionNumber, subscriptionStatus: t.subscriptions[0]?.status ?? 'NONE', branchCount: t.branches.filter((b) => b.isActive).length, syncStatus: t.externalAppMapping?.syncStatus ?? 'NOT_CONFIGURED' }));
    const opening = currentSnapshot ? tenants.filter((t) => t.createdAt < w.start && ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED'].includes(t.status)).length : 'N/A (historical snapshot unavailable)'; const created = tenants.filter((t) => t.createdAt >= w.start && t.createdAt <= w.end).length; const closed = tenants.filter((t) => t.cancelledAt && t.cancelledAt >= w.start && t.cancelledAt <= w.end).length; const closing = currentSnapshot ? tenants.filter((t) => ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED'].includes(t.status)).length : 'N/A (historical snapshot unavailable)';
    return { reportType: type, summaries: [{ label: 'Opening Active Salons', value: opening }, { label: 'New Salons', value: created }, { label: 'Closed/Cancelled Salons', value: closed }, { label: 'Closing Active Salons', value: closing }], ...page(rows, q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['Current-window rows are an explicitly documented as-of-today snapshot; non-current windows return only tenant create/cancel events persisted in the selected period', 'Opening and closing snapshots are unavailable outside the current as-of date because historical tenant state is not persisted', 'Created/cancelled counts use inclusive UTC timestamps', 'Operational customer/staff data is not queried']) };
  }
  const accounts = await prisma.paymentAccount.findMany({ where: q.accountId ? { id: q.accountId } : {}, include: { ledgerEntries: { where: { postedAt: { gte: w.start, lte: w.end }, ...(q.transactionType ? { referenceType: validEnum<AccountLedgerReferenceType>(q.transactionType, ledgerReferenceTypes) } : {}) }, orderBy: [{ postedAt: 'asc' }, { createdAt: 'asc' }] } } });
  const methodReferenceIds = q.paymentMethod ? new Set((await Promise.all([
    prisma.payment.findMany({ where: { method: validEnum<PaymentMethod>(q.paymentMethod, reportPaymentMethods), ...(q.accountId ? { accountId: q.accountId } : {}) }, select: { id: true } }),
    prisma.refundRecord.findMany({ where: { accountId: q.accountId || undefined, payment: { method: validEnum<PaymentMethod>(q.paymentMethod, reportPaymentMethods) } }, select: { id: true } }),
    prisma.paymentReversal.findMany({ where: { accountId: q.accountId || undefined, payment: { method: validEnum<PaymentMethod>(q.paymentMethod, reportPaymentMethods) } }, select: { id: true } }),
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
      rows.push({ id: e.id, publicId: e.publicId, sourceReference: e.referenceId, sourcePath: `/finance/transactions?accountId=${account.id}`, date: e.postedAt.toISOString().slice(0, 10), account: account.name, reference: e.referenceId, entryType: e.referenceType, debit: e.entryType === 'DEBIT' ? money(e.amountPaisa) : money(0n), credit: e.entryType === 'CREDIT' ? money(e.amountPaisa) : money(0n), runningBalance: money(running) });
    }
  }
  const transfers = await prisma.internalAccountTransfer.count({ where: { transferredAt: { gte: w.start, lte: w.end }, ...(q.accountId ? { OR: [{ fromAccountId: q.accountId }, { toAccountId: q.accountId }] } : {}) } });
  return { reportType: type, summaries: [{ label: 'Opening Balance', value: money(opening) }, { label: 'Money In', value: money(debit) }, { label: 'Money Out', value: money(credit) }, { label: 'Closing Balance', value: money(opening + debit - credit) }], ...page(rows, q), reconciliation: meta(w.end.toISOString().slice(0, 10), ['DEBIT = money in and CREDIT = money out', 'Closing = opening + debits - credits', `Internal transfers are excluded from revenue; ${transfers} transfer records are separately present`]) };
}
