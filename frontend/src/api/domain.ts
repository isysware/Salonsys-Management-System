import { api } from './client';
import { fetchAllPages } from './pagination';
import { mapPlan, type Dto } from './liveModels';

export interface PlanFeatureCatalogItem {
  key: string;
  name: string;
  category: string;
  description: string;
  isCore: boolean;
  isConfigurable?: boolean;
  status?: 'implemented' | 'partial' | 'unavailable';
}
export interface PageEntitlementRegistryEntry {
  key: string; label: string; department: string; kind?: string; description?: string;
  parentFeature?: string; route?: string; dependencies?: string[]; selectable?: boolean;
  universal?: boolean; implemented?: boolean; status?: string;
}

export const plansApi = {
  create: (payload: unknown) => api.post<unknown>('/api/v1/plans', payload),
  createAndPublish: (payload: unknown, idempotencyKey: string) => api.post<unknown>('/api/v1/plans/create-and-publish', payload, { idempotencyKey }),
  list: async () => {
    const { plans } = await api.get<{ plans: Dto[] }>('/api/v1/plans');
    const details = await Promise.allSettled(
      plans.map(async plan => mapPlan((await api.get<{ plan: Dto }>(`/api/v1/plans/${plan.code}`)).plan)),
    );
    // An orphaned/draftless plan must not make the entire dashboard stale.
    // Keep valid plans available and leave repair/deletion of the invalid row
    // to an explicit Super Admin action.
    return details.flatMap(result => {
      if (result.status === 'fulfilled') return [result.value];
      console.warn('Skipping incomplete plan detail while loading catalogue.', result.reason);
      return [];
    });
  },
  get: (code: string) => api.get<unknown>(`/api/v1/plans/${code}`),
  getFeaturesCatalog: () => api.get<{ features: PlanFeatureCatalogItem[]; dependencies: unknown; totalFeatures: number }>('/api/v1/plans/features/catalog'),
  getPageEntitlementsCatalog: () => api.get<{ version: number; entries: PageEntitlementRegistryEntry[] }>('/api/v1/plans/page-entitlements/catalog'),
  getVersions: (code: string) => api.get<unknown[]>(`/api/v1/plans/${code}/versions`),
  getDraft: (code: string) => api.get<unknown>(`/api/v1/plans/${code}/draft`),
  compareDraft: (code: string) => api.get<unknown>(`/api/v1/plans/${code}/draft/compare`),
  createDraft: (code: string, payload?: unknown) =>
    api.post<unknown>(`/api/v1/plans/${code}/draft`, payload),
  updateDraft: (code: string, payload: unknown) =>
    api.patch<unknown>(`/api/v1/plans/${code}/draft`, payload),
  publishDraft: (code: string, payload?: unknown) =>
    api.post<unknown>(`/api/v1/plans/${code}/publish`, payload),
  discardDraft: (code: string) =>
    api.del<unknown>(`/api/v1/plans/${code}/draft`),
  archivePlan: (code: string) =>
    api.post<unknown>(`/api/v1/plans/${code}/archive`),
  deleteDevelopmentPlan: (code: string) =>
    api.del<unknown>(`/api/v1/plans/${code}`),
};

export const tenantsApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return fetchAllPages<Dto>('/api/v1/tenants', params);
  },
  get: (id: string) => api.get<unknown>(`/api/v1/tenants/${id}`),
  update: (id: string, payload: unknown) => api.patch<unknown>(`/api/v1/tenants/${id}`, payload),
  onboard: (payload: unknown, idempotencyKey?: string) =>
    api.post<unknown>('/api/v1/tenants/onboard', payload, { idempotencyKey }),
  createOnboardingDraft: (payload: unknown) =>
    api.post<unknown>('/api/v1/tenants/onboarding/drafts', payload),
  updateOnboardingDraft: (draftId: string, payload: unknown) =>
    api.patch<unknown>(`/api/v1/tenants/onboarding/drafts/${draftId}`, payload),
  submitOnboardingDraft: (draftId: string, payload?: unknown, idempotencyKey?: string) =>
    api.post<unknown>(`/api/v1/tenants/onboarding/drafts/${draftId}/submit`, payload, { idempotencyKey }),
  generateOwnerActivation: (id: string) => api.post<{ activationPath: string; expiresAt: string; syncStatus: string }>(`/api/v1/tenants/${id}/owner-activation`),
};

export const subscriptionsApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return fetchAllPages<Dto>('/api/v1/subscriptions', params);
  },
  get: (id: string) => api.get<unknown>(`/api/v1/subscriptions/${id}`),
  lifecycle: (id: string, payload: unknown) =>
    api.post<unknown>(`/api/v1/subscriptions/${id}/lifecycle`, payload),
  planChange: (id: string, payload: unknown) =>
    api.post<unknown>(`/api/v1/subscriptions/${id}/scheduled-changes`, payload),
  planChangePreview: (id: string, payload: unknown) =>
    api.post<unknown>(`/api/v1/subscriptions/${id}/plan-change/preview`, payload),
  priceAdjustment: (id: string, payload: unknown) =>
    api.post<unknown>(`/api/v1/subscriptions/${id}/price-adjustments`, payload),
  bulkPriceMigration: (payload: unknown, idempotencyKey?: string) =>
    api.post<unknown>('/api/v1/subscriptions/bulk-price-migration', payload, { idempotencyKey }),
  cancelScheduledChange: async (id: string) => {
    const detail = await api.get<Dto>(`/api/v1/subscriptions/${id}`);
    const change = detail.scheduledChanges.find((row: Dto) => row.status === 'PENDING' && row.changeKind === 'PLAN_CHANGE');
    if (!change) throw new Error('No pending plan change was found. Refresh the subscription.');
    return api.del(`/api/v1/subscriptions/${id}/scheduled-changes/${change.id}`, { reason: 'Cancelled from subscription plan editor' });
  },
};

export const settingsApi = {
  get: async () => (await api.get<{ settings: Dto }>('/api/v1/settings')).settings,
  update: async (payload: unknown) => (await api.put<{ settings: Dto }>('/api/v1/settings', payload)).settings,
  reset: async () => (await api.post<{ settings: Dto }>('/api/v1/settings/reset')).settings,
};

export const developerApi = {
  resetDevelopmentData: () => api.post<{ database: string; deleted: Record<string, number>; preserved: string[] }>('/api/v1/developer/reset-data'),
};

export const auditApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    return fetchAllPages<Dto>('/api/v1/audit-events', params);
  },
};
