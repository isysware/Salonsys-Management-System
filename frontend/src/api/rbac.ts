import { api } from './client';
import { fetchAllPages } from './pagination';
import type { Dto } from './liveModels';

function mapPrivileges(dto: Dto): UserPrivilegeState {
  return { userId: dto.user.id, roleCode: dto.user.role,
    overrides: Object.fromEntries(dto.overrides.map((row: Dto) => [row.pageKey, { [row.action]: row.effect === 'ALLOW' }])),
    effective: Object.fromEntries(Object.entries(dto.effectivePermissions.pages).map(([key, page]) => [key, (page as Dto).actions])),
  };
}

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
  getRegistry: async () => {
    const result = await api.get<Dto>('/api/v1/permissions/registry');
    return { pages: result.modules.flatMap((module: Dto) => module.submodules.flatMap((submodule: Dto) => submodule.pages.map((page: Dto) => ({ ...page,
      moduleCode: module.module, moduleLabel: module.label, submoduleCode: submodule.submodule, submoduleLabel: submodule.submodule,
      pageLabel: page.displayName, protected: page.isProtected })))) as PortalPageDefinition[] };
  },
  getCatalog: () => api.get<unknown>('/api/v1/permissions/catalog'),
  getRoles: async () => (await api.get<{ roles: Dto[] }>('/api/v1/roles')).roles,
  getUsers: async () => (await fetchAllPages<Dto>('/api/v1/users')).map(user => ({ ...user, fullName: user.name, roleCode: user.role })) as PortalUserRecord[],
  createUser: (payload: { email: string; name: string; username: string; department: string; roleCode: string; phone?: string; notes?: string; mfaEnabled?: boolean }) =>
    api.post<PortalUserRecord>('/api/v1/users', payload),
  updateUser: (userId: string, payload: Partial<{ name: string; department: string; phone: string; notes: string; mfaEnabled: boolean }>) =>
    api.patch<PortalUserRecord>(`/api/v1/users/${userId}`, payload),
  assignRole: (userId: string, roleCode: string) =>
    api.patch<PortalUserRecord>(`/api/v1/users/${userId}/role`, { roleCode }),
  activateUser: (userId: string) =>
    api.post<PortalUserRecord>(`/api/v1/users/${userId}/activate`),
  deactivateUser: (userId: string, reason: string, status = 'DEACTIVATED') =>
    api.post<PortalUserRecord>(`/api/v1/users/${userId}/deactivate`, { reason, status }),
  reissueInvitation: (userId: string) =>
    api.post<{ invitationToken?: string; expiresAt?: string }>(`/api/v1/users/${userId}/reissue-invitation`),
  updateRolePermissions: (roleCode: string, permissions: unknown) =>
    api.put<unknown>(`/api/v1/roles/${roleCode}/permissions`, { permissions: Object.fromEntries(Object.entries(permissions as Dto).map(([module, flags]) => [module,
      Object.fromEntries(Object.entries(flags).map(([key, value]) => ['can' + key[0].toUpperCase() + key.slice(1), value]))])) }),
  resetRolePermissions: (roleCode: string) =>
    api.post<unknown>(`/api/v1/roles/${roleCode}/permissions/reset`),
  getUserPrivileges: async (userId: string) =>
    mapPrivileges(await api.get<Dto>(`/api/v1/users/${userId}/privileges`)),
  updateUserPrivileges: (
    userId: string,
    privileges: Array<{ pageKey: string; action: string; allowed: boolean }>,
  ) => api.put<unknown>(`/api/v1/users/${userId}/privileges`, { mode: 'OVERRIDES', overrides: privileges.map(p => ({ pageKey: p.pageKey, action: p.action.toUpperCase(), effect: p.allowed ? 'ALLOW' : 'DENY' })) }),
  resetUserPrivileges: async (userId: string) => {
    await api.post(`/api/v1/users/${userId}/privileges/reset`, {});
    return rbacApi.getUserPrivileges(userId);
  },
};
