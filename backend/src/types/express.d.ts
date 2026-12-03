import type { PortalRole, UserStatus } from '@prisma/client';
import type { EffectivePermissionsResult } from '../modules/rbac/permissionResolver.js';

export interface AuthenticatedActorContext {
  userId: string;
  name: string;
  email: string;
  username: string;
  roleCode: PortalRole;
  status: UserStatus;
  department: string;
  isProtected: boolean;
  mustChangePassword: boolean;
  sessionId: string;
  permissionsVersion: number;
  effectivePermissions: EffectivePermissionsResult;
  authTransport: 'bearer' | 'cookie';
  ipAddress: string | null;
  correlationId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedActorContext;
      correlationId?: string;
    }
  }
}
