import { api } from './client';
import { fetchAllPages } from './pagination';
import { mapInvoice, type Dto } from './liveModels';

export const invoicesApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return fetchAllPages<Dto>('/api/v1/invoices', params);
  },
  get: async (id: string) => (await api.get<{ invoice: Dto }>(`/api/v1/invoices/${id}`)).invoice,
  previewFirst: (payload: unknown) => api.post<unknown>('/api/v1/invoices/first/preview', payload),
  createFirst: (payload: unknown, idempotencyKey?: string) =>
    api.post<unknown>('/api/v1/invoices/first', payload, { idempotencyKey }),
  createRenewal: async (payload: unknown, idempotencyKey?: string) => {
    const result = await api.post<{ invoice: Dto }>('/api/v1/invoices/renew', payload, { idempotencyKey });
    return mapInvoice((await api.get<{ invoice: Dto }>(`/api/v1/invoices/${result.invoice.id}`)).invoice);
  },
  previewBatchRenewal: (payload: unknown) =>
    api.post<unknown>('/api/v1/invoices/batch-renew/preview', payload),
  executeBatchRenewal: (payload: unknown, idempotencyKey?: string) =>
    api.post<unknown>('/api/v1/invoices/batch-renew', payload, { idempotencyKey }),
  applyCreditNote: (invoiceId: string, payload: unknown) =>
    api.post<unknown>(`/api/v1/invoices/${invoiceId}/credit-notes`, payload),
};

export const paymentsApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return fetchAllPages<Dto>('/api/v1/payments', params);
  },
  get: (id: string) => api.get<unknown>(`/api/v1/payments/${id}`),
  record: (payload: unknown, idempotencyKey?: string) =>
    api.post<unknown>('/api/v1/payments', payload, { idempotencyKey }),
  clear: (paymentId: string, payload?: unknown) =>
    api.post<unknown>(`/api/v1/payments/${paymentId}/clear`, payload),
  reverse: (paymentId: string, payload: unknown) =>
    api.post<unknown>(`/api/v1/payments/${paymentId}/reverse`, payload),
};

export const paymentProofsApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return fetchAllPages<Dto>('/api/v1/payment-proofs', params);
  },
  upload: (formData: FormData) => api.upload<unknown>('/api/v1/payment-proofs', formData),
  verify: (proofId: string, payload?: unknown) =>
    api.post<unknown>(`/api/v1/payment-proofs/${proofId}/verify`, payload),
  reject: (proofId: string, payload: { reason: string }) =>
    api.post<unknown>(`/api/v1/payment-proofs/${proofId}/reject`, payload),
};

export const khataApi = {
  getClientLedger: (tenantId: string) =>
    api.get<unknown>(`/api/v1/clients/${tenantId}/ledger`),
  applyAdvance: (tenantId: string, payload: { invoiceId: string; amountPaisa: number; idempotencyKey?: string }) =>
    api.post<unknown>(`/api/v1/invoices/${payload.invoiceId}/apply-advance`, { tenantId, amountPaisa: payload.amountPaisa }, { idempotencyKey: payload.idempotencyKey }),
  recordRefund: (payload: unknown, idempotencyKey?: string) =>
    api.post<unknown>('/api/v1/refunds', payload, { idempotencyKey }),
};

export const accountsApi = {
  list: () => fetchAllPages<Dto>('/api/v1/accounts'),
  get: (id: string) => api.get<unknown>(`/api/v1/accounts/${id}`),
  create: (payload: unknown) => api.post<unknown>('/api/v1/accounts', payload),
  update: (id: string, payload: unknown) => api.patch<unknown>(`/api/v1/accounts/${id}`, payload),
  deactivate: (id: string) => api.post<unknown>(`/api/v1/accounts/${id}/deactivate`),
  transfer: (payload: unknown, idempotencyKey?: string) =>
    api.post<unknown>('/api/v1/accounts/transfers', payload, { idempotencyKey }),
  getLedger: (id: string) => api.get<unknown[]>(`/api/v1/accounts/${id}/ledger`),
};
