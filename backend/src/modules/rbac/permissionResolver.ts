import type {
  ModulePermissionKey,
  PagePermissionDefinition,
  PermissionActionKey,
  PermissionOverrideEffect,
  PortalRole,
  RolePermission,
  UserPagePermissionOverride,
  UserStatus,
} from '@prisma/client';
import { ForbiddenError } from '../../lib/errors.js';
import {
  ACTION_TO_ROLE_MATRIX_FLAGS,
  MODULE_DISPLAY_META,
  PORTAL_PAGE_REGISTRY,
  type PagePermissionDefinitionSeed,
} from './pageRegistry.js';

export interface RolePermissionFlags {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canRefund: boolean;
  canExport: boolean;
  canSettings: boolean;
}

export interface EffectivePagePermissions {
  pageKey: string;
  module: ModulePermissionKey;
  submodule: string;
  displayName: string;
  routePath: string;
  parentPageKey: string | null;
  navGroupId: string;
  navOrder: number;
  showInSidebar: boolean;
  isProtected: boolean;
  supportedActions: PermissionActionKey[];
  actions: Partial<Record<PermissionActionKey, boolean>>;
  canAccessPage: boolean;
  source: 'ROOT_PROTECTED' | 'ROLE_DEFAULT' | 'CUSTOM_OVERRIDE' | 'INACTIVE_DENIED';
}

export interface EffectivePermissionsResult {
  userId: string;
  roleCode: PortalRole;
  userStatus: UserStatus;
  statusAllowed: boolean;
  isRootProtectedSuperAdmin: boolean;
  hasCustomPermissions: boolean;
  modulePermissions: Record<ModulePermissionKey, RolePermissionFlags>;
  pages: Record<string, EffectivePagePermissions>;
  accessibleRoutes: string[];
  sidebarNavPageKeys: string[];
  summary: {
    grantedPageCount: number;
    totalPageCount: number;
    grantedOperationsCount: number;
    overrideCount: number;
  };
}

export interface ResolvableUserContext {
  id: string;
  status: UserStatus;
  isProtected: boolean;
  hasCustomPermissions: boolean;
  role: {
    code: PortalRole;
    isSystemLocked: boolean;
    permissions: Pick<
      RolePermission,
      | 'module'
      | 'canView'
      | 'canCreate'
      | 'canEdit'
      | 'canApprove'
      | 'canRefund'
      | 'canExport'
      | 'canSettings'
    >[];
  };
  permissionOverrides: Pick<
    UserPagePermissionOverride,
    'pageKey' | 'action' | 'effect' | 'reason'
  >[];
}

export function evaluateRoleActionFlag(
  rolePerms: RolePermissionFlags | undefined,
  action: PermissionActionKey
): boolean {
  if (!rolePerms) return false;
  const candidateFlags = ACTION_TO_ROLE_MATRIX_FLAGS[action];
  if (!candidateFlags || candidateFlags.length === 0) return false;
  return candidateFlags.some((flag) => Boolean(rolePerms[flag]));
}

/**
 * Authoritative deterministic permission resolver.
 * Precedence order:
 *   1. Inactive / invited / deactivated / restricted user -> DENY ALL
 *   2. Active Root Protected SUPER_ADMIN -> ALLOW ALL supported operations
 *   3. Protected operation restrictions cannot be bypassed by custom grants
 *   4. Explicit user DENY override on (pageKey, action) or page VIEW -> DENY
 *   5. Explicit user ALLOW override on supported action (when page VIEW is allowed) -> ALLOW
 *   6. Assigned RolePermission matrix fallback -> ALLOW / DENY
 *   7. Default deny
 */
export function resolveEffectiveUserPermissions(
  user: ResolvableUserContext,
  dbPageDefinitions?: Pick<
    PagePermissionDefinition,
    | 'pageKey'
    | 'module'
    | 'submodule'
    | 'displayName'
    | 'routePath'
    | 'parentPageKey'
    | 'supportedActions'
    | 'navGroupId'
    | 'navOrder'
    | 'showInSidebar'
    | 'isProtected'
  >[]
): EffectivePermissionsResult {
  const catalog: ReadonlyArray<
    Pick<
      PagePermissionDefinitionSeed,
      | 'pageKey'
      | 'module'
      | 'submodule'
      | 'displayName'
      | 'routePath'
      | 'parentPageKey'
      | 'supportedActions'
      | 'navGroupId'
      | 'navOrder'
      | 'showInSidebar'
      | 'isProtected'
    >
  > =
    dbPageDefinitions && dbPageDefinitions.length > 0
      ? dbPageDefinitions
      : PORTAL_PAGE_REGISTRY;

  const statusAllowed = user.status === 'ACTIVE';
  const isRootProtectedSuperAdmin =
    statusAllowed && user.role.code === 'SUPER_ADMIN' && user.isProtected;

  const modulePermMap = {} as Record<ModulePermissionKey, RolePermissionFlags>;
  for (const moduleKey of Object.keys(MODULE_DISPLAY_META) as ModulePermissionKey[]) {
    const found = user.role.permissions.find((rp) => rp.module === moduleKey);
    if (!statusAllowed) {
      modulePermMap[moduleKey] = {
        canView: false,
        canCreate: false,
        canEdit: false,
        canApprove: false,
        canRefund: false,
        canExport: false,
        canSettings: false,
      };
    } else if (user.role.code === 'SUPER_ADMIN') {
      modulePermMap[moduleKey] = {
        canView: true,
        canCreate: true,
        canEdit: true,
        canApprove: true,
        canRefund: true,
        canExport: true,
        canSettings: true,
      };
    } else {
      modulePermMap[moduleKey] = {
        canView: Boolean(found?.canView),
        canCreate: Boolean(found?.canCreate),
        canEdit: Boolean(found?.canEdit),
        canApprove: Boolean(found?.canApprove),
        canRefund: Boolean(found?.canRefund),
        canExport: Boolean(found?.canExport),
        canSettings: Boolean(found?.canSettings),
      };
    }
  }

  const overrideIndex = new Map<string, PermissionOverrideEffect>();
  for (const ov of user.permissionOverrides) {
    const key = `${ov.pageKey}:${ov.action}`;
    // If multiple ever existed in-memory, explicit DENY wins
    const prev = overrideIndex.get(key);
    if (prev !== 'DENY') {
      overrideIndex.set(key, ov.effect);
    }
  }

  const pages: Record<string, EffectivePagePermissions> = {};
  const accessibleRoutes: string[] = [];
  const sidebarNavPageKeys: string[] = [];
  let grantedPageCount = 0;
  let grantedOperationsCount = 0;

  for (const pageDef of catalog) {
    const actions: Partial<Record<PermissionActionKey, boolean>> = {};
    let hasPageOverride = false;

    if (!statusAllowed) {
      for (const act of pageDef.supportedActions) {
        actions[act] = false;
      }
      pages[pageDef.pageKey] = {
        pageKey: pageDef.pageKey,
        module: pageDef.module,
        submodule: pageDef.submodule,
        displayName: pageDef.displayName,
        routePath: pageDef.routePath,
        parentPageKey: pageDef.parentPageKey,
        navGroupId: pageDef.navGroupId,
        navOrder: pageDef.navOrder,
        showInSidebar: pageDef.showInSidebar,
        isProtected: pageDef.isProtected,
        supportedActions: [...pageDef.supportedActions],
        actions,
        canAccessPage: false,
        source: 'INACTIVE_DENIED',
      };
      continue;
    }

    if (isRootProtectedSuperAdmin) {
      for (const act of pageDef.supportedActions) {
        actions[act] = true;
        grantedOperationsCount += 1;
      }
      grantedPageCount += 1;
      accessibleRoutes.push(pageDef.routePath);
      if (pageDef.showInSidebar) {
        sidebarNavPageKeys.push(pageDef.pageKey);
      }
      pages[pageDef.pageKey] = {
        pageKey: pageDef.pageKey,
        module: pageDef.module,
        submodule: pageDef.submodule,
        displayName: pageDef.displayName,
        routePath: pageDef.routePath,
        parentPageKey: pageDef.parentPageKey,
        navGroupId: pageDef.navGroupId,
        navOrder: pageDef.navOrder,
        showInSidebar: pageDef.showInSidebar,
        isProtected: pageDef.isProtected,
        supportedActions: [...pageDef.supportedActions],
        actions,
        canAccessPage: true,
        source: 'ROOT_PROTECTED',
      };
      continue;
    }

    // Resolve VIEW first (required for page access and dependent operations)
    const viewOverride = overrideIndex.get(`${pageDef.pageKey}:VIEW`);
    if (viewOverride !== undefined) hasPageOverride = true;

    const parentViewOverride = pageDef.parentPageKey
      ? overrideIndex.get(`${pageDef.parentPageKey}:VIEW`)
      : undefined;

    let canViewPage =
      viewOverride === 'DENY'
        ? false
        : viewOverride === 'ALLOW'
          ? true
          : evaluateRoleActionFlag(modulePermMap[pageDef.module], 'VIEW');

    // If parent page VIEW was explicitly denied and this child wasn't explicitly ALLOWED, deny
    if (parentViewOverride === 'DENY' && viewOverride !== 'ALLOW') {
      canViewPage = false;
    }

    for (const act of pageDef.supportedActions) {
      if (act === 'VIEW') {
        actions.VIEW = canViewPage;
        if (canViewPage) grantedOperationsCount += 1;
        continue;
      }

      const ov = overrideIndex.get(`${pageDef.pageKey}:${act}`);
      if (ov !== undefined) hasPageOverride = true;

      let allowed = false;
      if (ov === 'DENY') {
        allowed = false;
      } else if (!canViewPage) {
        // Cannot execute mutations/exports on a page the user cannot view
        allowed = false;
      } else if (ov === 'ALLOW') {
        allowed = true;
      } else {
        allowed = evaluateRoleActionFlag(modulePermMap[pageDef.module], act);
      }

      actions[act] = allowed;
      if (allowed) grantedOperationsCount += 1;
    }

    if (canViewPage) {
      grantedPageCount += 1;
      accessibleRoutes.push(pageDef.routePath);
      if (pageDef.showInSidebar) {
        sidebarNavPageKeys.push(pageDef.pageKey);
      }
    }

    pages[pageDef.pageKey] = {
      pageKey: pageDef.pageKey,
      module: pageDef.module,
      submodule: pageDef.submodule,
      displayName: pageDef.displayName,
      routePath: pageDef.routePath,
      parentPageKey: pageDef.parentPageKey,
      navGroupId: pageDef.navGroupId,
      navOrder: pageDef.navOrder,
      showInSidebar: pageDef.showInSidebar,
      isProtected: pageDef.isProtected,
      supportedActions: [...pageDef.supportedActions],
      actions,
      canAccessPage: canViewPage,
      source: hasPageOverride ? 'CUSTOM_OVERRIDE' : 'ROLE_DEFAULT',
    };
  }

  return {
    userId: user.id,
    roleCode: user.role.code,
    userStatus: user.status,
    statusAllowed,
    isRootProtectedSuperAdmin,
    hasCustomPermissions: user.hasCustomPermissions || user.permissionOverrides.length > 0,
    modulePermissions: modulePermMap,
    pages,
    accessibleRoutes,
    sidebarNavPageKeys,
    summary: {
      grantedPageCount,
      totalPageCount: catalog.length,
      grantedOperationsCount,
      overrideCount: user.permissionOverrides.length,
    },
  };
}

export function hasEffectivePagePermission(
  effective: EffectivePermissionsResult,
  pageKey: string,
  action: PermissionActionKey
): boolean {
  if (!effective.statusAllowed) return false;
  if (effective.isRootProtectedSuperAdmin) return true;
  const page = effective.pages[pageKey];
  if (!page) return false;
  return Boolean(page.actions[action]);
}

export interface TargetUserSummary {
  id: string;
  roleCode: PortalRole;
  status: UserStatus;
  isProtected: boolean;
}

export type UserManagementOperation =
  | 'VIEW'
  | 'UPDATE_PROFILE'
  | 'CHANGE_ROLE'
  | 'ACTIVATE'
  | 'DEACTIVATE'
  | 'MANAGE_SESSIONS'
  | 'MANAGE_PRIVILEGES'
  | 'REISSUE_INVITATION';

/**
 * Enforces Protected Super Admin invariants, self-lockout safeguards,
 * and delegation boundaries across all user management operations.
 */
export function assertCanManageTargetUser(
  actor: {
    userId: string;
    roleCode: PortalRole;
    isProtected: boolean;
    effectivePermissions: EffectivePermissionsResult;
  },
  target: TargetUserSummary,
  activeSuperAdminCount: number,
  operation: UserManagementOperation
): void {
  const actorIsSuperAdmin = actor.roleCode === 'SUPER_ADMIN';

  // Non-SUPER_ADMIN cannot perform any write/session operation on SUPER_ADMIN accounts
  if (target.roleCode === 'SUPER_ADMIN' && !actorIsSuperAdmin && operation !== 'VIEW') {
    throw new ForbiddenError(
      'Protected Super Admin account: Only an active Super Administrator can manage this account.',
      'PROTECTED_SUPER_ADMIN'
    );
  }

  // Nobody can deactivate, demote, or lock out a protected root Super Admin
  if (target.isProtected && (operation === 'DEACTIVATE' || operation === 'CHANGE_ROLE')) {
    throw new ForbiddenError(
      'Root Super Administrator is permanently protected from deactivation or role demotion.',
      'PROTECTED_ACCOUNT_LOCKED'
    );
  }

  // Last active Super Admin anti-lockout guard
  if (
    target.roleCode === 'SUPER_ADMIN' &&
    target.status === 'ACTIVE' &&
    activeSuperAdminCount <= 1 &&
    (operation === 'DEACTIVATE' || operation === 'CHANGE_ROLE')
  ) {
    throw new ForbiddenError(
      'Anti-Lockout Safeguard: Cannot deactivate or demote the last remaining active Super Administrator.',
      'LAST_SUPER_ADMIN_LOCKOUT'
    );
  }

  // Prevent non-Super Admin from modifying their own role/privileges/status (self-escalation / self-lockout)
  if (
    actor.userId === target.id &&
    !actorIsSuperAdmin &&
    (operation === 'CHANGE_ROLE' ||
      operation === 'MANAGE_PRIVILEGES' ||
      operation === 'DEACTIVATE' ||
      operation === 'ACTIVATE')
  ) {
    throw new ForbiddenError(
      'Administrators cannot alter their own role, custom privileges, or activation status.',
      'SELF_MODIFICATION_FORBIDDEN'
    );
  }

  // Protect Super Admin sessions from revocation by lower-privileged admins
  if (
    target.roleCode === 'SUPER_ADMIN' &&
    target.isProtected &&
    actor.userId !== target.id &&
    operation === 'MANAGE_SESSIONS' &&
    !actor.isProtected
  ) {
    throw new ForbiddenError(
      'Protected Super Admin sessions cannot be revoked by another account.',
      'PROTECTED_SUPER_ADMIN'
    );
  }
}

/**
 * Prevents privilege escalation: non-SUPER_ADMIN actors may only grant ALLOW
 * permissions that they themselves effectively hold.
 */
export function assertDelegationWithinActorScope(
  actorEffective: EffectivePermissionsResult,
  requestedAllowPermissions: Array<{ pageKey: string; action: PermissionActionKey }>
): void {
  if (actorEffective.roleCode === 'SUPER_ADMIN' && actorEffective.statusAllowed) {
    return;
  }

  for (const reqPerm of requestedAllowPermissions) {
    if (!hasEffectivePagePermission(actorEffective, reqPerm.pageKey, reqPerm.action)) {
      throw new ForbiddenError(
        `Delegation denied: you cannot grant permission '${reqPerm.pageKey}.${reqPerm.action}' because your own account does not hold it.`,
        'PRIVILEGE_ESCALATION_DENIED',
        reqPerm
      );
    }
  }
}
