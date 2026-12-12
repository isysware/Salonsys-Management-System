export type ReportType = 'REVENUE_INVOICES_TAX' | 'COLLECTIONS_ADVANCES_REFUNDS' | 'SUBSCRIPTIONS_RENEWALS_RETENTION' | 'TENANT_GROWTH_PLAN_PERFORMANCE' | 'PAYMENT_ACCOUNTS_TRANSFERS';
export type ReportPreset = 'TODAY' | 'THIS_MONTH' | 'CUSTOM';
export interface ReportFilters { preset: ReportPreset; startDate?: string; endDate?: string; asOfDate?: string; tenantId?: string; planCode?: string; status?: string; accountId?: string; paymentMethod?: string; transactionType?: string; syncStatus?: string; }
export interface ReportSummary { label: string; value: string | number; tone?: 'default' | 'positive' | 'warning' | 'negative'; }
export interface ReportTableRow { id: string; [key: string]: unknown; }
export interface ReportPagination { page: number; pageSize: number; total: number; totalPages: number; }
export interface ReconciliationMetadata { source: 'POSTGRESQL'; calculatedAt: string; timezone: string; currency: 'PKR'; asOfDate?: string; invariants: string[]; }
export interface ReportResponse { reportType: ReportType; summaries: ReportSummary[]; rows: ReportTableRow[]; pagination: ReportPagination; reconciliation: ReconciliationMetadata; }
export interface ExportRequest { reportType: ReportType; format: 'PDF' | 'XLSX'; filters: ReportFilters; }
