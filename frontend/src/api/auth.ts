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

export const authApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const res = await api.post<LoginResponse>('/api/v1/auth/login', { email, password });
    if (res?.accessToken) {
      setAccessToken(res.accessToken);
    }
    return res;
  },

  async me(): Promise<AuthUser> {
    return api.get<AuthUser>('/api/v1/auth/me');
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
    await api.post('/api/v1/auth/accept-invitation', { token, fullName, password });
  },
};
