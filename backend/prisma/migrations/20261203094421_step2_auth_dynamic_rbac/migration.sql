-- CreateEnum
CREATE TYPE "PermissionActionKey" AS ENUM ('VIEW', 'CREATE', 'EDIT', 'APPROVE', 'MANAGE', 'PUBLISH', 'RECEIVE_PAYMENT', 'REVERSE_TRANSACTION', 'REFUND', 'EXPORT', 'PRINT', 'SHARE', 'DEACTIVATE', 'SETTINGS');

-- CreateEnum
CREATE TYPE "PermissionOverrideEffect" AS ENUM ('ALLOW', 'DENY');

-- CreateEnum
CREATE TYPE "PermissionAuditAction" AS ENUM ('ROLE_PERMISSIONS_UPDATED', 'ROLE_PERMISSIONS_RESET', 'USER_PERMISSIONS_UPDATED', 'USER_PERMISSIONS_RESET', 'USER_ROLE_CHANGED');

-- AlterTable
ALTER TABLE "auth_sessions" ADD COLUMN     "csrfTokenHash" VARCHAR(128),
ADD COLUMN     "lastActiveAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "revokedReason" VARCHAR(120);

-- AlterTable
ALTER TABLE "portal_users" ADD COLUMN     "hasCustomPermissions" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "passwordUpdatedAt" TIMESTAMPTZ(6),
ADD COLUMN     "permissionsVersion" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "page_permission_definitions" (
    "id" UUID NOT NULL,
    "pageKey" VARCHAR(80) NOT NULL,
    "module" "ModulePermissionKey" NOT NULL,
    "submodule" VARCHAR(64) NOT NULL,
    "displayName" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "routePath" VARCHAR(160) NOT NULL,
    "parentPageKey" VARCHAR(80),
    "capabilityKeys" JSONB NOT NULL DEFAULT '[]',
    "supportedActions" "PermissionActionKey"[],
    "navGroupId" VARCHAR(64) NOT NULL,
    "navOrder" INTEGER NOT NULL DEFAULT 0,
    "showInSidebar" BOOLEAN NOT NULL DEFAULT true,
    "isProtected" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "page_permission_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_page_permission_overrides" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "pageDefinitionId" UUID NOT NULL,
    "pageKey" VARCHAR(80) NOT NULL,
    "action" "PermissionActionKey" NOT NULL,
    "effect" "PermissionOverrideEffect" NOT NULL,
    "isProtectedLocked" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "assignedById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_page_permission_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permission_audit_history" (
    "id" UUID NOT NULL,
    "targetUserId" UUID,
    "targetRoleId" UUID,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "actorRole" VARCHAR(32) NOT NULL,
    "action" "PermissionAuditAction" NOT NULL,
    "beforeSnapshot" JSONB NOT NULL,
    "afterSnapshot" JSONB NOT NULL,
    "reason" TEXT,
    "correlationId" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permission_audit_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "page_permission_definitions_pageKey_key" ON "page_permission_definitions"("pageKey");

-- CreateIndex
CREATE INDEX "page_permission_definitions_module_navOrder_idx" ON "page_permission_definitions"("module", "navOrder");

-- CreateIndex
CREATE INDEX "page_permission_definitions_routePath_idx" ON "page_permission_definitions"("routePath");

-- CreateIndex
CREATE INDEX "user_page_permission_overrides_userId_pageKey_idx" ON "user_page_permission_overrides"("userId", "pageKey");

-- CreateIndex
CREATE INDEX "user_page_permission_overrides_pageDefinitionId_idx" ON "user_page_permission_overrides"("pageDefinitionId");

-- CreateIndex
CREATE UNIQUE INDEX "user_page_permission_overrides_userId_pageKey_action_key" ON "user_page_permission_overrides"("userId", "pageKey", "action");

-- CreateIndex
CREATE INDEX "permission_audit_history_targetUserId_createdAt_idx" ON "permission_audit_history"("targetUserId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "permission_audit_history_targetRoleId_createdAt_idx" ON "permission_audit_history"("targetRoleId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "permission_audit_history_actorId_idx" ON "permission_audit_history"("actorId");

-- AddForeignKey
ALTER TABLE "user_page_permission_overrides" ADD CONSTRAINT "user_page_permission_overrides_userId_fkey" FOREIGN KEY ("userId") REFERENCES "portal_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_page_permission_overrides" ADD CONSTRAINT "user_page_permission_overrides_pageDefinitionId_fkey" FOREIGN KEY ("pageDefinitionId") REFERENCES "page_permission_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_page_permission_overrides" ADD CONSTRAINT "user_page_permission_overrides_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permission_audit_history" ADD CONSTRAINT "permission_audit_history_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permission_audit_history" ADD CONSTRAINT "permission_audit_history_targetRoleId_fkey" FOREIGN KEY ("targetRoleId") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permission_audit_history" ADD CONSTRAINT "permission_audit_history_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
