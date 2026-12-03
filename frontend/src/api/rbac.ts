import { api } from './client';

export interface PortalPageDefinition {
  pageKey: string;
  moduleCode: string;
  moduleLabel: string;
  submoduleCode: string;
  submoduleLabel: string;
  pageLabel: string;
  routePath: string;
  supportedActions: string[];
  protected?: boolean;
}

export interface UserPrivilegeState {
  userId: string;
  roleCode: string;
  overrides: Record<string, Record<string, boolean>>;
  effective: Record<string, Record<string, boolean>>;
}

export interface PortalUserRecord {
  id: string;
  email: string;
  fullName: string;
  roleCode: string;
  roleName?: string;
  status: string;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export const rbacApi = {
  getRegistry: () => api.get<{ pages: PortalPageDefinition[] }>('/api/v1/permissions/registry'),
  getCatalog: () => api.get<unknown>('/api/v1/permissions/catalog'),
  getRoles: () => api.get<unknown[]>('/api/v1/roles'),
  getUsers: () => api.get<PortalUserRecord[]>('/api/v1/users'),
  createUser: (payload: { email: string; fullName: string; roleCode: string; password?: string }) =>
    api.post<PortalUserRecord>('/api/v1/users', payload),
  updateUser: (userId: string, payload: Partial<{ fullName: string; roleCode: string; status: string }>) =>
    api.patch<PortalUserRecord>(`/api/v1/users/${userId}`, payload),
  getUserPrivileges: (userId: string) =>
    api.get<UserPrivilegeState>(`/api/v1/users/${userId}/privileges`),
  updateUserPrivileges: (
    userId: string,
    privileges: Array<{ pageKey: string; action: string; allowed: boolean }>,
  ) => api.put<UserPrivilegeState>(`/api/v1/users/${userId}/privileges`, { privileges }),
  resetUserPrivileges: (userId: string) =>
    api.post<UserPrivilegeState>(`/api/v1/users/${userId}/privileges/reset`),
};
