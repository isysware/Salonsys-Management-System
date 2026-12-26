import { api, setAccessToken } from './client';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  roleCode: string;
  roleName?: string;
  status: string;
  mustChangePassword?: boolean;
  effectivePermissions?: string[];
  permissions?: Record<string, Record<string, boolean>>;
  pageAccess?: Record<string, boolean>;
}

export interface LoginResponse {
  user: AuthUser;
  accessToken?: string;
  mustChangePassword?: boolean;
}

export interface AuthProfileDto {
  user: Omit<AuthUser, 'fullName' | 'roleCode'> & { name: string; role: string; roleDisplayName?: string };
  effectivePermissions: { pages: Record<string, { actions: Record<string, boolean>; canAccessPage: boolean }> };
  accessToken?: string;
}

export function mapAuthProfile(profile: AuthProfileDto): AuthUser {
  if (!profile?.user?.id || !profile.effectivePermissions?.pages) {
    throw new Error('Invalid authenticated profile response.');
  }
  return {
    ...profile.user,
    fullName: profile.user.name,
    roleCode: profile.user.role,
    roleName: profile.user.roleDisplayName,
    permissions: Object.fromEntries(Object.entries(profile.effectivePermissions.pages).map(([key, page]) =>
      [key, Object.fromEntries(Object.entries(page.actions).map(([action, allowed]) => [action.toLowerCase(), allowed]))])),
    pageAccess: Object.fromEntries(Object.entries(profile.effectivePermissions.pages).map(([key, page]) => [key, page.canAccessPage])),
  };
}

export const authApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const res = await api.post<AuthProfileDto>('/api/v1/auth/login', { email, password });
    if (res?.accessToken) {
      setAccessToken(res.accessToken);
    }
    return { user: mapAuthProfile(res), accessToken: res.accessToken };
  },

  async me(): Promise<AuthUser> {
    return mapAuthProfile(await api.get<AuthProfileDto>('/api/v1/auth/me'));
  },

  async logout(): Promise<void> {
    try {
      await api.post('/api/v1/auth/logout');
    } finally {
      setAccessToken(null);
    }
  },

  async logoutAll(): Promise<void> {
    try {
      await api.post('/api/v1/auth/logout-all');
    } finally {
      setAccessToken(null);
    }
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await api.post('/api/v1/auth/change-password', { currentPassword, newPassword });
  },

  async forgotPassword(email: string): Promise<void> {
    await api.post('/api/v1/auth/forgot-password', { email });
  },

  async resetPassword(token: string, newPassword: string): Promise<void> {
    await api.post('/api/v1/auth/reset-password', { token, newPassword });
  },

  async acceptInvitation(token: string, fullName: string, password: string): Promise<void> {
    await api.post('/api/v1/auth/accept-invitation', { token, name: fullName, password });
  },
};
