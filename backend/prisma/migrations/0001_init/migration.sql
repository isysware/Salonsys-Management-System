-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PortalRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'BILLING_FINANCE', 'SALES_ONBOARDING', 'SUPPORT_SPECIALIST', 'AUDITOR');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INVITED', 'DEACTIVATED', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "ModulePermissionKey" AS ENUM ('PLATFORM_OVERVIEW', 'SALON_CLIENTS', 'PLANS_CATALOGUE', 'BILLING_COLLECTIONS', 'FINANCE_ACCOUNTS', 'HOSTING_DOMAINS', 'BUSINESS_REPORTS', 'ADMINISTRATION');

-- CreateEnum
CREATE TYPE "PlanCode" AS ENUM ('BASIC', 'STANDARD', 'PRO');

-- CreateEnum
CREATE TYPE "FeatureKey" AS ENUM ('pos', 'services', 'packages', 'clients', 'client_khata', 'appointments', 'bookings', 'cash', 'inventory', 'expenses', 'attendance', 'payroll', 'commission', 'tips', 'reports_basic', 'reports_advanced', 'vendors', 'loyalty', 'biometrics', 'branded_sms');

-- CreateEnum
CREATE TYPE "TenantStatus" AS ENUM ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OnboardingProvisioningStatus" AS ENUM ('DRAFT', 'PENDING_PROVISIONING', 'PROVISIONED', 'FAILED');

-- CreateEnum
CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "BillingAnchorType" AS ENUM ('ANNIVERSARY', 'FIRST_OF_MONTH', 'CUSTOM', 'CUSTOM_FIRST_PERIOD', 'CALENDAR_MONTH');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING', 'TRIALING', 'ACTIVE', 'GRACE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "SubscriptionLifecycleActionType" AS ENUM ('GRANT_GRACE', 'SET_PAST_DUE', 'TOGGLE_HOLD', 'SUSPEND', 'REACTIVATE', 'CANCEL', 'CHANGE_BILLING_CYCLE');

-- CreateEnum
CREATE TYPE "ChangeTiming" AS ENUM ('IMMEDIATE', 'NEXT_RENEWAL');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('FIXED_AMOUNT', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "ScheduledChangeKind" AS ENUM ('PLAN_CHANGE', 'PRICE_CHANGE', 'MIGRATION');

-- CreateEnum
CREATE TYPE "ScheduledChangeStatus" AS ENUM ('PENDING', 'APPLIED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SubscriptionPriceHistoryType" AS ENUM ('MANUAL_ADJUSTMENT', 'CUSTOM_NEGOTIATION', 'GLOBAL_MIGRATION', 'TEMPORARY_DISCOUNT_APPLIED', 'TEMPORARY_DISCOUNT_REMOVED', 'TEMPORARY_DISCOUNT_EXPIRED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOIDED');

-- CreateEnum
CREATE TYPE "InvoicePurpose" AS ENUM ('SETUP_FEE', 'MONTHLY_RENEWAL', 'ANNUAL_SUBSCRIPTION', 'EXTRA_BRANCH', 'CUSTOM_PRORATION', 'ADJUSTMENT', 'FIRST_INVOICE');

-- CreateEnum
CREATE TYPE "InvoiceLinePurpose" AS ENUM ('SETUP_FEE', 'SUBSCRIPTION', 'EXTRA_BRANCH', 'CUSTOM_PRORATION', 'DISCOUNT', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "AllocationSourceType" AS ENUM ('CLEARED_PAYMENT', 'CUSTOMER_ADVANCE', 'CREDIT_NOTE');

-- CreateEnum
CREATE TYPE "AdjustmentTargetPurpose" AS ENUM ('SETUP_FEE', 'SUBSCRIPTION');

-- CreateEnum
CREATE TYPE "InvoiceAdjustmentType" AS ENUM ('CREDIT_NOTE', 'VOID', 'REOPEN', 'TAX_ADJUSTMENT');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'JAZZCASH', 'EASYPAISA', 'GATEWAY', 'CHEQUE');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('CLEARED', 'PENDING_CLEARANCE', 'PARTIALLY_REFUNDED', 'REFUNDED', 'REVERSED');

-- CreateEnum
CREATE TYPE "PaymentProofStatus" AS ENUM ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AdvanceEntryType" AS ENUM ('DEPOSIT', 'CONSUMPTION', 'REFUND', 'REVERSAL_CLAWBACK');

-- CreateEnum
CREATE TYPE "RefundType" AS ENUM ('PAYMENT_REFUND', 'INVOICE_REFUND', 'ADVANCE_REFUND');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'CLEARING', 'OTHER');

-- CreateEnum
CREATE TYPE "LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "AccountLedgerReferenceType" AS ENUM ('PAYMENT', 'TRANSFER', 'ADJUSTMENT', 'REVERSAL', 'REFUND');

-- CreateEnum
CREATE TYPE "ProviderType" AS ENUM ('NAMECHEAP', 'CPANEL_WHM', 'VERCEL', 'CLOUDFLARE', 'CUSTOM_MANUAL');

-- CreateEnum
CREATE TYPE "ProviderRole" AS ENUM ('DOMAIN_REGISTRAR', 'DNS_PROVIDER', 'HOSTING_PROVIDER', 'DEPLOYMENT_PROVIDER');

-- CreateEnum
CREATE TYPE "ProviderConnectionStatus" AS ENUM ('MOCK_CONFIGURED', 'NOT_CONNECTED', 'ERROR', 'VERIFYING');

-- CreateEnum
CREATE TYPE "EnvironmentType" AS ENUM ('PRODUCTION', 'STAGING');

-- CreateEnum
CREATE TYPE "EnvironmentHealthStatus" AS ENUM ('HEALTHY', 'DEGRADED', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "DomainType" AS ENUM ('SAAS_SUBDOMAIN', 'CUSTOM_DOMAIN');

-- CreateEnum
CREATE TYPE "DomainVerificationStatus" AS ENUM ('VERIFIED', 'PENDING_DNS', 'FAILED_VERIFICATION', 'UNASSIGNED');

-- CreateEnum
CREATE TYPE "SslStatus" AS ENUM ('ACTIVE', 'PENDING_ISSUANCE', 'EXPIRED', 'UNCONFIGURED');

-- CreateEnum
CREATE TYPE "DomainLifecycleStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'INACTIVE');

-- CreateEnum
CREATE TYPE "PlatformAuditEventType" AS ENUM ('tenant', 'subscription', 'billing', 'payment', 'account', 'system', 'plan', 'security', 'infrastructure');

-- CreateEnum
CREATE TYPE "SetupFeeRecognitionPolicy" AS ENUM ('UPON_ONBOARDING_FULFILLMENT', 'UPON_PAYMENT_COLLECTION', 'DEFERRED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('proof', 'renewal', 'info', 'alert');

-- CreateEnum
CREATE TYPE "OutboxDeliveryStatus" AS ENUM ('PENDING', 'PROCESSING', 'DELIVERED', 'FAILED', 'DEAD_LETTER');

-- CreateEnum
CREATE TYPE "IdempotencyStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "code" "PortalRole" NOT NULL,
    "displayName" VARCHAR(80) NOT NULL,
    "description" TEXT NOT NULL,
    "isSystemLocked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "module" "ModulePermissionKey" NOT NULL,
    "canView" BOOLEAN NOT NULL DEFAULT false,
    "canCreate" BOOLEAN NOT NULL DEFAULT false,
    "canEdit" BOOLEAN NOT NULL DEFAULT false,
    "canApprove" BOOLEAN NOT NULL DEFAULT false,
    "canRefund" BOOLEAN NOT NULL DEFAULT false,
    "canExport" BOOLEAN NOT NULL DEFAULT false,
    "canSettings" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "updatedById" UUID,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portal_users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "username" VARCHAR(64) NOT NULL,
    "passwordHash" VARCHAR(255),
    "roleId" UUID NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'INVITED',
    "department" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(32),
    "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "mfaSecretEnc" TEXT,
    "isProtected" BOOLEAN NOT NULL DEFAULT false,
    "lastLoginAt" TIMESTAMPTZ(6),
    "notes" TEXT,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "portal_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_invitations" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "tokenHash" VARCHAR(128) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "acceptedAt" TIMESTAMPTZ(6),
    "revokedAt" TIMESTAMPTZ(6),
    "invitedById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "refreshTokenHash" VARCHAR(128) NOT NULL,
    "ipAddress" VARCHAR(64),
    "userAgent" TEXT,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "revokedAt" TIMESTAMPTZ(6),
    "replacedBySessionId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" VARCHAR(128) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),
    "requestedIp" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" UUID NOT NULL,
    "singletonKey" VARCHAR(32) NOT NULL DEFAULT 'DEFAULT',
    "companyProfileJson" JSONB NOT NULL,
    "regionalJson" JSONB NOT NULL,
    "taxAndDiscountsJson" JSONB NOT NULL,
    "billingDefaultsJson" JSONB NOT NULL,
    "invoicePreferencesJson" JSONB NOT NULL,
    "paymentPreferencesJson" JSONB NOT NULL,
    "defaultReceivingAccountId" UUID,
    "setupFeeRecognitionPolicy" "SetupFeeRecognitionPolicy" NOT NULL DEFAULT 'UPON_ONBOARDING_FULFILLMENT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_audit_events" (
    "id" UUID NOT NULL,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "actorRole" VARCHAR(32) NOT NULL,
    "action" VARCHAR(100) NOT NULL,
    "entity" VARCHAR(64) NOT NULL,
    "entityId" VARCHAR(128) NOT NULL,
    "eventType" "PlatformAuditEventType" NOT NULL,
    "detailsJson" JSONB NOT NULL DEFAULT '{}',
    "ipAddress" VARCHAR(64),
    "correlationId" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_notifications" (
    "id" UUID NOT NULL,
    "recipientUserId" UUID,
    "targetRole" "PortalRole",
    "title" VARCHAR(160) NOT NULL,
    "message" TEXT NOT NULL,
    "notificationType" "NotificationType" NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMPTZ(6),
    "actionPath" VARCHAR(255),
    "actionLabel" VARCHAR(80),
    "sourceEntity" VARCHAR(64),
    "sourceEntityId" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plans" (
    "id" UUID NOT NULL,
    "code" "PlanCode" NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" TEXT NOT NULL,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "currentVersionId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_versions" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "planCode" "PlanCode" NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "monthlyPricePaisa" BIGINT NOT NULL,
    "annualPricePaisa" BIGINT NOT NULL,
    "setupFeePaisa" BIGINT NOT NULL,
    "includedBranches" INTEGER NOT NULL,
    "extraBranchMonthlyPricePaisa" BIGINT NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" DATE NOT NULL,
    "changeReason" TEXT,
    "publishedById" UUID,
    "publishedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_draft_versions" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "baseVersionId" UUID,
    "targetVersionNumber" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "monthlyPricePaisa" BIGINT NOT NULL,
    "annualPricePaisa" BIGINT NOT NULL,
    "setupFeePaisa" BIGINT NOT NULL,
    "includedBranches" INTEGER NOT NULL,
    "extraBranchMonthlyPricePaisa" BIGINT NOT NULL,
    "maxBranches" INTEGER NOT NULL,
    "maxStaff" INTEGER NOT NULL,
    "maxDevices" INTEGER NOT NULL,
    "allowedModules" "FeatureKey"[],
    "effectiveFrom" DATE NOT NULL,
    "changeReason" TEXT NOT NULL DEFAULT '',
    "updatedById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "plan_draft_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_feature_entitlements" (
    "id" UUID NOT NULL,
    "planVersionId" UUID NOT NULL,
    "featureKey" "FeatureKey" NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "plan_feature_entitlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_usage_quotas" (
    "id" UUID NOT NULL,
    "planVersionId" UUID NOT NULL,
    "maxBranches" INTEGER NOT NULL,
    "maxStaff" INTEGER NOT NULL,
    "maxDevices" INTEGER NOT NULL,
    "isProvisional" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "plan_usage_quotas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_publication_logs" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "planVersionId" UUID NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "changeReason" TEXT NOT NULL,
    "publishedById" UUID,
    "publishedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_publication_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenants" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "status" "TenantStatus" NOT NULL DEFAULT 'TRIAL',
    "contractPlanCode" "PlanCode" NOT NULL,
    "contractPlanVersionId" UUID NOT NULL,
    "contractMonthlyPaisa" BIGINT NOT NULL,
    "extraBranchPricePaisa" BIGINT NOT NULL,
    "agreedSetupFeePaisa" BIGINT NOT NULL,
    "discountPaisa" BIGINT NOT NULL DEFAULT 0,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'PKR',
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Karachi',
    "setupFulfilled" BOOLEAN NOT NULL DEFAULT false,
    "setupFulfilledAt" DATE,
    "notes" TEXT,
    "suspendedAt" TIMESTAMPTZ(6),
    "suspensionReason" TEXT,
    "cancelledAt" TIMESTAMPTZ(6),
    "cancellationReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_owners" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "proposedUsername" VARCHAR(64),
    "cnicMasked" VARCHAR(32),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_owners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_branches" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "branchCode" VARCHAR(32),
    "name" VARCHAR(128) NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "address" TEXT NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "managerName" VARCHAR(128),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_onboarding_states" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "provisioningStatus" "OnboardingProvisioningStatus" NOT NULL DEFAULT 'PENDING_PROVISIONING',
    "completedStep" INTEGER NOT NULL DEFAULT 6,
    "onboardedById" UUID,
    "onboardedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "provisionedAt" TIMESTAMPTZ(6),
    "failureReason" TEXT,
    "metadataJson" JSONB,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_onboarding_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_status_history" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "previousStatus" "TenantStatus" NOT NULL,
    "newStatus" "TenantStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "changedById" UUID,
    "changedByName" VARCHAR(128) NOT NULL,
    "changedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_app_tenant_mappings" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "externalTenantId" VARCHAR(128),
    "externalDefaultBranchId" VARCHAR(128),
    "externalOwnerUserId" VARCHAR(128),
    "syncStatus" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "entitlementVersion" INTEGER NOT NULL DEFAULT 1,
    "lastSyncedAt" TIMESTAMPTZ(6),
    "lastSyncError" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "external_app_tenant_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "planCode" "PlanCode" NOT NULL,
    "planVersionId" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "billingCycle" "BillingCycle" NOT NULL,
    "billingAnchorType" "BillingAnchorType" NOT NULL DEFAULT 'ANNIVERSARY',
    "currentPeriodStart" DATE NOT NULL,
    "currentPeriodEnd" DATE NOT NULL,
    "graceUntil" DATE,
    "extraBranches" INTEGER NOT NULL DEFAULT 0,
    "contractMonthlyPaisa" BIGINT NOT NULL,
    "customBasePricePaisa" BIGINT,
    "autoRenew" BOOLEAN NOT NULL DEFAULT true,
    "manualHold" BOOLEAN NOT NULL DEFAULT false,
    "isManualOverride" BOOLEAN NOT NULL DEFAULT false,
    "manualOverrideReason" TEXT,
    "suspendedAt" TIMESTAMPTZ(6),
    "suspensionReason" TEXT,
    "cancelledAt" TIMESTAMPTZ(6),
    "cancellationReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_contract_snapshots" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "planVersionId" UUID NOT NULL,
    "planCode" "PlanCode" NOT NULL,
    "allowedModules" "FeatureKey"[],
    "maxBranches" INTEGER NOT NULL,
    "maxStaff" INTEGER NOT NULL,
    "maxDevices" INTEGER NOT NULL,
    "agreedMonthlyPricePaisa" BIGINT NOT NULL,
    "agreedAnnualPricePaisa" BIGINT NOT NULL,
    "agreedSetupFeePaisa" BIGINT NOT NULL,
    "extraBranchMonthlyPricePaisa" BIGINT NOT NULL,
    "setupFeeWaived" BOOLEAN NOT NULL DEFAULT false,
    "snapshotAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_contract_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_price_history" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "oldMonthlyPaisa" BIGINT NOT NULL,
    "newMonthlyPaisa" BIGINT NOT NULL,
    "deltaMonthlyPaisa" BIGINT NOT NULL,
    "billingCycle" "BillingCycle" NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "timing" "ChangeTiming" NOT NULL,
    "changeType" "SubscriptionPriceHistoryType" NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "approvedBy" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_price_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_temporary_discounts" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "discountType" "DiscountType" NOT NULL,
    "discountPaisa" BIGINT NOT NULL,
    "percentValue" INTEGER,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "expiredAt" TIMESTAMPTZ(6),
    "removedAt" TIMESTAMPTZ(6),
    "removalReason" TEXT,
    "reason" TEXT NOT NULL,
    "appliedById" UUID,
    "appliedByName" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_temporary_discounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_scheduled_changes" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "changeKind" "ScheduledChangeKind" NOT NULL,
    "targetPlanCode" "PlanCode",
    "targetPlanVersionId" UUID,
    "targetExtraBranches" INTEGER,
    "targetMonthlyPaisa" BIGINT,
    "effectiveDate" DATE NOT NULL,
    "timing" "ChangeTiming" NOT NULL DEFAULT 'NEXT_RENEWAL',
    "status" "ScheduledChangeStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "cancelledReason" TEXT,
    "appliedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscription_scheduled_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_lifecycle_history" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "action" "SubscriptionLifecycleActionType" NOT NULL,
    "previousStatus" "SubscriptionStatus" NOT NULL,
    "newStatus" "SubscriptionStatus" NOT NULL,
    "previousPeriodEnd" DATE,
    "newPeriodEnd" DATE,
    "graceUntil" DATE,
    "manualHold" BOOLEAN,
    "authorizedOverride" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT NOT NULL,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_lifecycle_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "invoiceNumber" VARCHAR(48) NOT NULL,
    "tenantId" UUID NOT NULL,
    "subscriptionId" UUID,
    "purpose" "InvoicePurpose" NOT NULL,
    "issueDate" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "subtotalPaisa" BIGINT NOT NULL,
    "setupDiscountPaisa" BIGINT NOT NULL DEFAULT 0,
    "subscriptionDiscountPaisa" BIGINT NOT NULL DEFAULT 0,
    "discountPaisa" BIGINT NOT NULL DEFAULT 0,
    "setupTaxPaisa" BIGINT NOT NULL DEFAULT 0,
    "subscriptionTaxPaisa" BIGINT NOT NULL DEFAULT 0,
    "taxPaisa" BIGINT NOT NULL DEFAULT 0,
    "taxRatePercent" INTEGER NOT NULL DEFAULT 0,
    "isTaxInclusive" BOOLEAN NOT NULL DEFAULT false,
    "grossTotalPaisa" BIGINT NOT NULL,
    "creditNotesTotalPaisa" BIGINT NOT NULL DEFAULT 0,
    "paidAmountPaisa" BIGINT NOT NULL DEFAULT 0,
    "setupFeeSettledPaisa" BIGINT NOT NULL DEFAULT 0,
    "subscriptionSettledPaisa" BIGINT NOT NULL DEFAULT 0,
    "outstandingPaisa" BIGINT NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'ISSUED',
    "pricingSnapshotJson" JSONB,
    "idempotencyKey" VARCHAR(128) NOT NULL,
    "voidedAt" TIMESTAMPTZ(6),
    "voidReason" TEXT,
    "voidedById" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_lines" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "lineOrder" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "purpose" "InvoiceLinePurpose" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPricePaisa" BIGINT NOT NULL,
    "subtotalPaisa" BIGINT NOT NULL,
    "discountPaisa" BIGINT NOT NULL DEFAULT 0,
    "taxPaisa" BIGINT NOT NULL DEFAULT 0,
    "settledPaisa" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "invoice_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_allocations" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "paymentId" UUID,
    "advanceEntryId" UUID,
    "creditNoteId" UUID,
    "tenantId" UUID NOT NULL,
    "sourceType" "AllocationSourceType" NOT NULL,
    "amountPaisa" BIGINT NOT NULL,
    "setupFeePaisa" BIGINT NOT NULL DEFAULT 0,
    "subscriptionPaisa" BIGINT NOT NULL DEFAULT 0,
    "extraBranchPaisa" BIGINT NOT NULL DEFAULT 0,
    "allocatedAt" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_notes" (
    "id" UUID NOT NULL,
    "creditNoteNumber" VARCHAR(48) NOT NULL,
    "invoiceId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "amountPaisa" BIGINT NOT NULL,
    "targetPurpose" "AdjustmentTargetPurpose",
    "reason" TEXT NOT NULL,
    "issuedAt" DATE NOT NULL,
    "issuedById" UUID,
    "issuedByName" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_adjustment_history" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "adjustmentType" "InvoiceAdjustmentType" NOT NULL,
    "previousOutstandingPaisa" BIGINT NOT NULL,
    "newOutstandingPaisa" BIGINT NOT NULL,
    "amountPaisa" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_adjustment_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "receiptNumber" VARCHAR(48) NOT NULL,
    "tenantId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "amountPaisa" BIGINT NOT NULL,
    "refundedAmountPaisa" BIGINT NOT NULL DEFAULT 0,
    "paymentDate" DATE NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "referenceNumber" VARCHAR(128) NOT NULL,
    "proofId" UUID,
    "status" "PaymentStatus" NOT NULL DEFAULT 'CLEARED',
    "isAdvanceDeposit" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "idempotencyKey" VARCHAR(128),
    "clearedAt" TIMESTAMPTZ(6),
    "createdById" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_proofs" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "claimedAmountPaisa" BIGINT NOT NULL,
    "bankName" VARCHAR(120) NOT NULL,
    "referenceNumber" VARCHAR(128) NOT NULL,
    "slipUrl" TEXT NOT NULL,
    "submittedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "PaymentProofStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "verifiedAccountId" UUID,
    "verifiedAt" TIMESTAMPTZ(6),
    "verifiedById" UUID,
    "verifiedByName" VARCHAR(128),
    "rejectionReason" TEXT,
    "rejectedAt" TIMESTAMPTZ(6),
    "rejectedById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payment_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_advance_accounts" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "unappliedBalancePaisa" BIGINT NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "customer_advance_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_advance_entries" (
    "id" UUID NOT NULL,
    "advanceAccountId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "entryType" "AdvanceEntryType" NOT NULL,
    "paymentId" UUID,
    "invoiceId" UUID,
    "refundId" UUID,
    "amountPaisa" BIGINT NOT NULL,
    "balanceAfterPaisa" BIGINT NOT NULL,
    "description" TEXT NOT NULL,
    "entryDate" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_advance_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_records" (
    "id" UUID NOT NULL,
    "refundNumber" VARCHAR(48) NOT NULL,
    "tenantId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "refundType" "RefundType" NOT NULL,
    "paymentId" UUID,
    "invoiceId" UUID,
    "amountPaisa" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "refundDate" DATE NOT NULL,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refund_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_reversals" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "reversalNumber" VARCHAR(48) NOT NULL,
    "amountPaisa" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "reversedDate" DATE NOT NULL,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_reversals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_accounts" (
    "id" UUID NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "accountType" "AccountType" NOT NULL,
    "accountNumberMasked" VARCHAR(64) NOT NULL,
    "bankName" VARCHAR(120),
    "openingBalancePaisa" BIGINT NOT NULL DEFAULT 0,
    "balancePaisa" BIGINT NOT NULL DEFAULT 0,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'PKR',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivationReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payment_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_ledger_entries" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "entryType" "LedgerDirection" NOT NULL,
    "amountPaisa" BIGINT NOT NULL,
    "balanceAfterPaisa" BIGINT NOT NULL,
    "referenceType" "AccountLedgerReferenceType" NOT NULL,
    "referenceId" VARCHAR(128) NOT NULL,
    "description" TEXT NOT NULL,
    "postedAt" DATE NOT NULL,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internal_account_transfers" (
    "id" UUID NOT NULL,
    "transferNumber" VARCHAR(48) NOT NULL,
    "fromAccountId" UUID NOT NULL,
    "toAccountId" UUID NOT NULL,
    "amountPaisa" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "transferredAt" DATE NOT NULL,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "idempotencyKey" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "internal_account_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "infrastructure_providers" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "providerType" "ProviderType" NOT NULL,
    "roles" "ProviderRole"[],
    "accountLabel" VARCHAR(120) NOT NULL,
    "environmentScope" VARCHAR(32) NOT NULL,
    "status" "ProviderConnectionStatus" NOT NULL DEFAULT 'NOT_CONNECTED',
    "apiEndpoint" VARCHAR(255) NOT NULL,
    "configMetadataJson" JSONB NOT NULL DEFAULT '{}',
    "credentialVaultRef" VARCHAR(255),
    "lastVerifiedAt" TIMESTAMPTZ(6),
    "lastError" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "infrastructure_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hosting_environments" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "environmentType" "EnvironmentType" NOT NULL,
    "providerId" UUID NOT NULL,
    "deploymentReference" VARCHAR(120) NOT NULL,
    "healthStatus" "EnvironmentHealthStatus" NOT NULL DEFAULT 'HEALTHY',
    "region" VARCHAR(80) NOT NULL,
    "primaryHostname" VARCHAR(255) NOT NULL,
    "tenantCount" INTEGER NOT NULL DEFAULT 0,
    "lastDeployedAt" TIMESTAMPTZ(6),
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "hosting_environments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salon_domain_mappings" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "domain" VARCHAR(255) NOT NULL,
    "domainType" "DomainType" NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "verificationStatus" "DomainVerificationStatus" NOT NULL DEFAULT 'PENDING_DNS',
    "expectedDnsRecordsJson" JSONB NOT NULL DEFAULT '[]',
    "sslStatus" "SslStatus" NOT NULL DEFAULT 'PENDING_ISSUANCE',
    "lifecycleStatus" "DomainLifecycleStatus" NOT NULL DEFAULT 'ACTIVE',
    "providerId" UUID,
    "hostingEnvironmentId" UUID,
    "lastVerifiedAt" TIMESTAMPTZ(6),
    "verifiedAt" TIMESTAMPTZ(6),
    "sslIssuedAt" TIMESTAMPTZ(6),
    "sslExpiresAt" TIMESTAMPTZ(6),
    "suspendedAt" TIMESTAMPTZ(6),
    "suspensionReason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "salon_domain_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "infrastructure_activity_logs" (
    "id" UUID NOT NULL,
    "category" VARCHAR(48) NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "target" VARCHAR(160) NOT NULL,
    "actorId" UUID,
    "actorName" VARCHAR(128) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "detailsJson" JSONB NOT NULL DEFAULT '{}',
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "infrastructure_activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transactional_outbox_events" (
    "id" UUID NOT NULL,
    "aggregateType" VARCHAR(64) NOT NULL,
    "aggregateId" VARCHAR(128) NOT NULL,
    "eventType" VARCHAR(100) NOT NULL,
    "targetSystem" VARCHAR(64) NOT NULL DEFAULT 'SALON_OPERATIONS_APP',
    "payloadJson" JSONB NOT NULL,
    "status" "OutboxDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "nextRetryAt" TIMESTAMPTZ(6),
    "lastError" TEXT,
    "deliveredAt" TIMESTAMPTZ(6),
    "correlationId" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "transactional_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_records" (
    "id" UUID NOT NULL,
    "idempotencyKey" VARCHAR(128) NOT NULL,
    "scope" VARCHAR(80) NOT NULL,
    "actorId" UUID,
    "requestHash" VARCHAR(128) NOT NULL,
    "status" "IdempotencyStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "responseStatus" INTEGER,
    "responseBodyJson" JSONB,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_delivery_logs" (
    "id" UUID NOT NULL,
    "outboxEventId" UUID NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "endpoint" VARCHAR(255) NOT NULL,
    "httpStatus" INTEGER,
    "requestSummaryJson" JSONB,
    "responseSummaryJson" JSONB,
    "errorMessage" TEXT,
    "durationMs" INTEGER,
    "attemptedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_delivery_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");

-- CreateIndex
CREATE INDEX "role_permissions_module_idx" ON "role_permissions"("module");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_roleId_module_key" ON "role_permissions"("roleId", "module");

-- CreateIndex
CREATE UNIQUE INDEX "portal_users_email_key" ON "portal_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "portal_users_username_key" ON "portal_users"("username");

-- CreateIndex
CREATE INDEX "portal_users_roleId_idx" ON "portal_users"("roleId");

-- CreateIndex
CREATE INDEX "portal_users_status_idx" ON "portal_users"("status");

-- CreateIndex
CREATE UNIQUE INDEX "user_invitations_tokenHash_key" ON "user_invitations"("tokenHash");

-- CreateIndex
CREATE INDEX "user_invitations_userId_createdAt_idx" ON "user_invitations"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "user_invitations_email_idx" ON "user_invitations"("email");

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_refreshTokenHash_key" ON "auth_sessions"("refreshTokenHash");

-- CreateIndex
CREATE INDEX "auth_sessions_userId_revokedAt_idx" ON "auth_sessions"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "auth_sessions_expiresAt_idx" ON "auth_sessions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_tokenHash_key" ON "password_reset_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_userId_idx" ON "password_reset_tokens"("userId");

-- CreateIndex
CREATE INDEX "password_reset_tokens_expiresAt_idx" ON "password_reset_tokens"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "system_settings_singletonKey_key" ON "system_settings"("singletonKey");

-- CreateIndex
CREATE INDEX "platform_audit_events_timestamp_idx" ON "platform_audit_events"("timestamp" DESC);

-- CreateIndex
CREATE INDEX "platform_audit_events_eventType_timestamp_idx" ON "platform_audit_events"("eventType", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "platform_audit_events_entity_entityId_idx" ON "platform_audit_events"("entity", "entityId");

-- CreateIndex
CREATE INDEX "platform_audit_events_actorId_idx" ON "platform_audit_events"("actorId");

-- CreateIndex
CREATE INDEX "platform_notifications_recipientUserId_isRead_createdAt_idx" ON "platform_notifications"("recipientUserId", "isRead", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "platform_notifications_targetRole_isRead_createdAt_idx" ON "platform_notifications"("targetRole", "isRead", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

-- CreateIndex
CREATE UNIQUE INDEX "plans_currentVersionId_key" ON "plans"("currentVersionId");

-- CreateIndex
CREATE INDEX "plan_versions_planCode_effectiveFrom_idx" ON "plan_versions"("planCode", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "plan_versions_planId_versionNumber_key" ON "plan_versions"("planId", "versionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "plan_versions_planCode_effectiveFrom_key" ON "plan_versions"("planCode", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "plan_draft_versions_planId_key" ON "plan_draft_versions"("planId");

-- CreateIndex
CREATE INDEX "plan_feature_entitlements_featureKey_idx" ON "plan_feature_entitlements"("featureKey");

-- CreateIndex
CREATE UNIQUE INDEX "plan_feature_entitlements_planVersionId_featureKey_key" ON "plan_feature_entitlements"("planVersionId", "featureKey");

-- CreateIndex
CREATE UNIQUE INDEX "plan_usage_quotas_planVersionId_key" ON "plan_usage_quotas"("planVersionId");

-- CreateIndex
CREATE INDEX "plan_publication_logs_planId_publishedAt_idx" ON "plan_publication_logs"("planId", "publishedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

-- CreateIndex
CREATE INDEX "tenants_status_idx" ON "tenants"("status");

-- CreateIndex
CREATE INDEX "tenants_contractPlanCode_idx" ON "tenants"("contractPlanCode");

-- CreateIndex
CREATE INDEX "tenants_createdAt_idx" ON "tenants"("createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "tenant_owners_tenantId_key" ON "tenant_owners"("tenantId");

-- CreateIndex
CREATE INDEX "tenant_owners_email_idx" ON "tenant_owners"("email");

-- CreateIndex
CREATE INDEX "tenant_branches_tenantId_isPrimary_idx" ON "tenant_branches"("tenantId", "isPrimary");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_onboarding_states_tenantId_key" ON "tenant_onboarding_states"("tenantId");

-- CreateIndex
CREATE INDEX "tenant_onboarding_states_provisioningStatus_idx" ON "tenant_onboarding_states"("provisioningStatus");

-- CreateIndex
CREATE INDEX "tenant_status_history_tenantId_changedAt_idx" ON "tenant_status_history"("tenantId", "changedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "external_app_tenant_mappings_tenantId_key" ON "external_app_tenant_mappings"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "external_app_tenant_mappings_externalTenantId_key" ON "external_app_tenant_mappings"("externalTenantId");

-- CreateIndex
CREATE INDEX "subscriptions_tenantId_status_idx" ON "subscriptions"("tenantId", "status");

-- CreateIndex
CREATE INDEX "subscriptions_status_currentPeriodEnd_idx" ON "subscriptions"("status", "currentPeriodEnd");

-- CreateIndex
CREATE INDEX "subscriptions_currentPeriodEnd_idx" ON "subscriptions"("currentPeriodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_contract_snapshots_subscriptionId_key" ON "subscription_contract_snapshots"("subscriptionId");

-- CreateIndex
CREATE INDEX "subscription_contract_snapshots_tenantId_idx" ON "subscription_contract_snapshots"("tenantId");

-- CreateIndex
CREATE INDEX "subscription_price_history_subscriptionId_createdAt_idx" ON "subscription_price_history"("subscriptionId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "subscription_price_history_tenantId_createdAt_idx" ON "subscription_price_history"("tenantId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "subscription_temporary_discounts_subscriptionId_isActive_idx" ON "subscription_temporary_discounts"("subscriptionId", "isActive");

-- CreateIndex
CREATE INDEX "subscription_temporary_discounts_endDate_isActive_idx" ON "subscription_temporary_discounts"("endDate", "isActive");

-- CreateIndex
CREATE INDEX "subscription_scheduled_changes_subscriptionId_status_idx" ON "subscription_scheduled_changes"("subscriptionId", "status");

-- CreateIndex
CREATE INDEX "subscription_scheduled_changes_effectiveDate_status_idx" ON "subscription_scheduled_changes"("effectiveDate", "status");

-- CreateIndex
CREATE INDEX "subscription_lifecycle_history_subscriptionId_createdAt_idx" ON "subscription_lifecycle_history"("subscriptionId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "subscription_lifecycle_history_tenantId_createdAt_idx" ON "subscription_lifecycle_history"("tenantId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoiceNumber_key" ON "invoices"("invoiceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_idempotencyKey_key" ON "invoices"("idempotencyKey");

-- CreateIndex
CREATE INDEX "invoices_tenantId_status_idx" ON "invoices"("tenantId", "status");

-- CreateIndex
CREATE INDEX "invoices_dueDate_status_idx" ON "invoices"("dueDate", "status");

-- CreateIndex
CREATE INDEX "invoices_issueDate_idx" ON "invoices"("issueDate");

-- CreateIndex
CREATE INDEX "invoices_tenantId_purpose_periodStart_periodEnd_idx" ON "invoices"("tenantId", "purpose", "periodStart", "periodEnd");

-- CreateIndex
CREATE INDEX "invoice_lines_invoiceId_idx" ON "invoice_lines"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_lines_invoiceId_lineOrder_key" ON "invoice_lines"("invoiceId", "lineOrder");

-- CreateIndex
CREATE INDEX "invoice_allocations_invoiceId_idx" ON "invoice_allocations"("invoiceId");

-- CreateIndex
CREATE INDEX "invoice_allocations_paymentId_idx" ON "invoice_allocations"("paymentId");

-- CreateIndex
CREATE INDEX "invoice_allocations_tenantId_idx" ON "invoice_allocations"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_creditNoteNumber_key" ON "credit_notes"("creditNoteNumber");

-- CreateIndex
CREATE INDEX "credit_notes_invoiceId_idx" ON "credit_notes"("invoiceId");

-- CreateIndex
CREATE INDEX "credit_notes_tenantId_issuedAt_idx" ON "credit_notes"("tenantId", "issuedAt");

-- CreateIndex
CREATE INDEX "invoice_adjustment_history_invoiceId_createdAt_idx" ON "invoice_adjustment_history"("invoiceId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "payments_receiptNumber_key" ON "payments"("receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "payments_proofId_key" ON "payments"("proofId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_idempotencyKey_key" ON "payments"("idempotencyKey");

-- CreateIndex
CREATE INDEX "payments_tenantId_paymentDate_idx" ON "payments"("tenantId", "paymentDate");

-- CreateIndex
CREATE INDEX "payments_accountId_referenceNumber_idx" ON "payments"("accountId", "referenceNumber");

-- CreateIndex
CREATE INDEX "payments_status_paymentDate_idx" ON "payments"("status", "paymentDate");

-- CreateIndex
CREATE INDEX "payment_proofs_status_submittedAt_idx" ON "payment_proofs"("status", "submittedAt" DESC);

-- CreateIndex
CREATE INDEX "payment_proofs_tenantId_idx" ON "payment_proofs"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "customer_advance_accounts_tenantId_key" ON "customer_advance_accounts"("tenantId");

-- CreateIndex
CREATE INDEX "customer_advance_entries_tenantId_entryDate_idx" ON "customer_advance_entries"("tenantId", "entryDate");

-- CreateIndex
CREATE INDEX "customer_advance_entries_advanceAccountId_createdAt_idx" ON "customer_advance_entries"("advanceAccountId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "refund_records_refundNumber_key" ON "refund_records"("refundNumber");

-- CreateIndex
CREATE INDEX "refund_records_tenantId_refundDate_idx" ON "refund_records"("tenantId", "refundDate");

-- CreateIndex
CREATE INDEX "refund_records_paymentId_idx" ON "refund_records"("paymentId");

-- CreateIndex
CREATE INDEX "refund_records_invoiceId_idx" ON "refund_records"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_reversals_paymentId_key" ON "payment_reversals"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_reversals_reversalNumber_key" ON "payment_reversals"("reversalNumber");

-- CreateIndex
CREATE INDEX "payment_reversals_tenantId_reversedDate_idx" ON "payment_reversals"("tenantId", "reversedDate");

-- CreateIndex
CREATE UNIQUE INDEX "payment_accounts_name_key" ON "payment_accounts"("name");

-- CreateIndex
CREATE INDEX "payment_accounts_accountType_isActive_idx" ON "payment_accounts"("accountType", "isActive");

-- CreateIndex
CREATE INDEX "account_ledger_entries_accountId_postedAt_createdAt_idx" ON "account_ledger_entries"("accountId", "postedAt", "createdAt");

-- CreateIndex
CREATE INDEX "account_ledger_entries_referenceType_referenceId_idx" ON "account_ledger_entries"("referenceType", "referenceId");

-- CreateIndex
CREATE UNIQUE INDEX "internal_account_transfers_transferNumber_key" ON "internal_account_transfers"("transferNumber");

-- CreateIndex
CREATE UNIQUE INDEX "internal_account_transfers_idempotencyKey_key" ON "internal_account_transfers"("idempotencyKey");

-- CreateIndex
CREATE INDEX "internal_account_transfers_fromAccountId_transferredAt_idx" ON "internal_account_transfers"("fromAccountId", "transferredAt");

-- CreateIndex
CREATE INDEX "internal_account_transfers_toAccountId_transferredAt_idx" ON "internal_account_transfers"("toAccountId", "transferredAt");

-- CreateIndex
CREATE UNIQUE INDEX "infrastructure_providers_name_key" ON "infrastructure_providers"("name");

-- CreateIndex
CREATE UNIQUE INDEX "hosting_environments_name_key" ON "hosting_environments"("name");

-- CreateIndex
CREATE UNIQUE INDEX "salon_domain_mappings_domain_key" ON "salon_domain_mappings"("domain");

-- CreateIndex
CREATE INDEX "salon_domain_mappings_tenantId_isPrimary_idx" ON "salon_domain_mappings"("tenantId", "isPrimary");

-- CreateIndex
CREATE INDEX "salon_domain_mappings_verificationStatus_lifecycleStatus_idx" ON "salon_domain_mappings"("verificationStatus", "lifecycleStatus");

-- CreateIndex
CREATE INDEX "infrastructure_activity_logs_category_timestamp_idx" ON "infrastructure_activity_logs"("category", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "transactional_outbox_events_status_nextRetryAt_idx" ON "transactional_outbox_events"("status", "nextRetryAt");

-- CreateIndex
CREATE INDEX "transactional_outbox_events_aggregateType_aggregateId_idx" ON "transactional_outbox_events"("aggregateType", "aggregateId");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_records_idempotencyKey_key" ON "idempotency_records"("idempotencyKey");

-- CreateIndex
CREATE INDEX "idempotency_records_expiresAt_idx" ON "idempotency_records"("expiresAt");

-- CreateIndex
CREATE INDEX "idempotency_records_scope_actorId_idx" ON "idempotency_records"("scope", "actorId");

-- CreateIndex
CREATE INDEX "integration_delivery_logs_outboxEventId_attemptNumber_idx" ON "integration_delivery_logs"("outboxEventId", "attemptNumber");

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_users" ADD CONSTRAINT "portal_users_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_users" ADD CONSTRAINT "portal_users_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invitations" ADD CONSTRAINT "user_invitations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "portal_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invitations" ADD CONSTRAINT "user_invitations_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "portal_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "portal_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_defaultReceivingAccountId_fkey" FOREIGN KEY ("defaultReceivingAccountId") REFERENCES "payment_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_audit_events" ADD CONSTRAINT "platform_audit_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_notifications" ADD CONSTRAINT "platform_notifications_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "portal_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plans" ADD CONSTRAINT "plans_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "plan_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_draft_versions" ADD CONSTRAINT "plan_draft_versions_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_draft_versions" ADD CONSTRAINT "plan_draft_versions_baseVersionId_fkey" FOREIGN KEY ("baseVersionId") REFERENCES "plan_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_draft_versions" ADD CONSTRAINT "plan_draft_versions_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_feature_entitlements" ADD CONSTRAINT "plan_feature_entitlements_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "plan_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_usage_quotas" ADD CONSTRAINT "plan_usage_quotas_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "plan_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_publication_logs" ADD CONSTRAINT "plan_publication_logs_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_publication_logs" ADD CONSTRAINT "plan_publication_logs_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_publication_logs" ADD CONSTRAINT "plan_publication_logs_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_contractPlanVersionId_fkey" FOREIGN KEY ("contractPlanVersionId") REFERENCES "plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_owners" ADD CONSTRAINT "tenant_owners_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_branches" ADD CONSTRAINT "tenant_branches_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_onboarding_states" ADD CONSTRAINT "tenant_onboarding_states_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_status_history" ADD CONSTRAINT "tenant_status_history_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_status_history" ADD CONSTRAINT "tenant_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_app_tenant_mappings" ADD CONSTRAINT "external_app_tenant_mappings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_contract_snapshots" ADD CONSTRAINT "subscription_contract_snapshots_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_contract_snapshots" ADD CONSTRAINT "subscription_contract_snapshots_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_contract_snapshots" ADD CONSTRAINT "subscription_contract_snapshots_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_price_history" ADD CONSTRAINT "subscription_price_history_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_price_history" ADD CONSTRAINT "subscription_price_history_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_price_history" ADD CONSTRAINT "subscription_price_history_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_temporary_discounts" ADD CONSTRAINT "subscription_temporary_discounts_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_temporary_discounts" ADD CONSTRAINT "subscription_temporary_discounts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_temporary_discounts" ADD CONSTRAINT "subscription_temporary_discounts_appliedById_fkey" FOREIGN KEY ("appliedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_scheduled_changes" ADD CONSTRAINT "subscription_scheduled_changes_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_scheduled_changes" ADD CONSTRAINT "subscription_scheduled_changes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_scheduled_changes" ADD CONSTRAINT "subscription_scheduled_changes_targetPlanVersionId_fkey" FOREIGN KEY ("targetPlanVersionId") REFERENCES "plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_lifecycle_history" ADD CONSTRAINT "subscription_lifecycle_history_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_lifecycle_history" ADD CONSTRAINT "subscription_lifecycle_history_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_lifecycle_history" ADD CONSTRAINT "subscription_lifecycle_history_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_allocations" ADD CONSTRAINT "invoice_allocations_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_allocations" ADD CONSTRAINT "invoice_allocations_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_allocations" ADD CONSTRAINT "invoice_allocations_advanceEntryId_fkey" FOREIGN KEY ("advanceEntryId") REFERENCES "customer_advance_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_allocations" ADD CONSTRAINT "invoice_allocations_creditNoteId_fkey" FOREIGN KEY ("creditNoteId") REFERENCES "credit_notes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_allocations" ADD CONSTRAINT "invoice_allocations_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_adjustment_history" ADD CONSTRAINT "invoice_adjustment_history_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_adjustment_history" ADD CONSTRAINT "invoice_adjustment_history_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_adjustment_history" ADD CONSTRAINT "invoice_adjustment_history_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "payment_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "payment_proofs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_verifiedAccountId_fkey" FOREIGN KEY ("verifiedAccountId") REFERENCES "payment_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_rejectedById_fkey" FOREIGN KEY ("rejectedById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_advance_accounts" ADD CONSTRAINT "customer_advance_accounts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_advance_entries" ADD CONSTRAINT "customer_advance_entries_advanceAccountId_fkey" FOREIGN KEY ("advanceAccountId") REFERENCES "customer_advance_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_advance_entries" ADD CONSTRAINT "customer_advance_entries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_advance_entries" ADD CONSTRAINT "customer_advance_entries_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_advance_entries" ADD CONSTRAINT "customer_advance_entries_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_advance_entries" ADD CONSTRAINT "customer_advance_entries_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "refund_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "payment_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reversals" ADD CONSTRAINT "payment_reversals_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reversals" ADD CONSTRAINT "payment_reversals_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reversals" ADD CONSTRAINT "payment_reversals_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "payment_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reversals" ADD CONSTRAINT "payment_reversals_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_accounts" ADD CONSTRAINT "payment_accounts_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_ledger_entries" ADD CONSTRAINT "account_ledger_entries_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "payment_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_ledger_entries" ADD CONSTRAINT "account_ledger_entries_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_account_transfers" ADD CONSTRAINT "internal_account_transfers_fromAccountId_fkey" FOREIGN KEY ("fromAccountId") REFERENCES "payment_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_account_transfers" ADD CONSTRAINT "internal_account_transfers_toAccountId_fkey" FOREIGN KEY ("toAccountId") REFERENCES "payment_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_account_transfers" ADD CONSTRAINT "internal_account_transfers_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hosting_environments" ADD CONSTRAINT "hosting_environments_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "infrastructure_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salon_domain_mappings" ADD CONSTRAINT "salon_domain_mappings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salon_domain_mappings" ADD CONSTRAINT "salon_domain_mappings_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "infrastructure_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salon_domain_mappings" ADD CONSTRAINT "salon_domain_mappings_hostingEnvironmentId_fkey" FOREIGN KEY ("hostingEnvironmentId") REFERENCES "hosting_environments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "infrastructure_activity_logs" ADD CONSTRAINT "infrastructure_activity_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "portal_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_delivery_logs" ADD CONSTRAINT "integration_delivery_logs_outboxEventId_fkey" FOREIGN KEY ("outboxEventId") REFERENCES "transactional_outbox_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- ============================================================================
-- EXPLICIT POSTGRESQL INTEGRITY CONSTRAINTS & PARTIAL UNIQUE INDEXES (STEP 1)
-- ============================================================================
-- Added beyond Prisma's declarative syntax to enforce domain & financial
-- invariants at the PostgreSQL storage engine level.

-- 1. Natural Renewal Billing Key Deduplication (Active Monthly/Annual Renewals)
CREATE UNIQUE INDEX "idx_invoices_renewal_natural_key"
ON "invoices" ("tenantId", "purpose", "periodStart", "periodEnd")
WHERE "status" <> 'VOIDED' AND "purpose" IN ('MONTHLY_RENEWAL', 'ANNUAL_SUBSCRIPTION');

-- 2. Payment Account Reference Uniqueness (Excluding Reversed Payments)
CREATE UNIQUE INDEX "idx_payments_account_ref_active"
ON "payments" ("accountId", "referenceNumber")
WHERE "status" <> 'REVERSED';

-- 3. Partial Unique Index for Primary Salon Domain per Tenant (When Active)
CREATE UNIQUE INDEX "idx_salon_domains_primary_active"
ON "salon_domain_mappings" ("tenantId")
WHERE "isPrimary" = true AND "lifecycleStatus" = 'ACTIVE';

-- 4. Financial & Date Boundary CHECK Constraints
ALTER TABLE "plan_versions"
  ADD CONSTRAINT "chk_plan_versions_nonneg_money" CHECK (
    "monthlyPricePaisa" >= 0
    AND "annualPricePaisa" >= 0
    AND "setupFeePaisa" >= 0
    AND "extraBranchMonthlyPricePaisa" >= 0
    AND "includedBranches" >= 1
    AND "versionNumber" >= 1
  );

ALTER TABLE "plan_usage_quotas"
  ADD CONSTRAINT "chk_plan_usage_quotas_positive" CHECK (
    "maxBranches" >= 1 AND "maxStaff" >= 1 AND "maxDevices" >= 1
  );

ALTER TABLE "tenants"
  ADD CONSTRAINT "chk_tenants_nonneg_money" CHECK (
    "contractMonthlyPaisa" >= 0
    AND "extraBranchPricePaisa" >= 0
    AND "agreedSetupFeePaisa" >= 0
    AND "discountPaisa" >= 0
  );

ALTER TABLE "subscriptions"
  ADD CONSTRAINT "chk_subscriptions_invariants" CHECK (
    "currentPeriodStart" < "currentPeriodEnd"
    AND "extraBranches" >= 0
    AND "contractMonthlyPaisa" >= 0
  );

ALTER TABLE "subscription_temporary_discounts"
  ADD CONSTRAINT "chk_temp_discounts_bounds" CHECK (
    "startDate" <= "endDate"
    AND "discountPaisa" >= 0
    AND ("percentValue" IS NULL OR ("percentValue" >= 1 AND "percentValue" <= 100))
  );

ALTER TABLE "invoices"
  ADD CONSTRAINT "chk_invoices_financial_bounds" CHECK (
    "periodStart" < "periodEnd"
    AND "issueDate" <= "dueDate"
    AND "subtotalPaisa" >= 0
    AND "setupDiscountPaisa" >= 0
    AND "subscriptionDiscountPaisa" >= 0
    AND "discountPaisa" >= 0
    AND "setupTaxPaisa" >= 0
    AND "subscriptionTaxPaisa" >= 0
    AND "taxPaisa" >= 0
    AND "taxRatePercent" >= 0 AND "taxRatePercent" <= 100
    AND "grossTotalPaisa" >= 0
    AND "creditNotesTotalPaisa" >= 0
    AND "paidAmountPaisa" >= 0
    AND "setupFeeSettledPaisa" >= 0
    AND "subscriptionSettledPaisa" >= 0
    AND "outstandingPaisa" >= 0
  );

ALTER TABLE "invoice_lines"
  ADD CONSTRAINT "chk_invoice_lines_nonneg" CHECK (
    "quantity" >= 1
    AND "unitPricePaisa" >= 0
    AND "subtotalPaisa" >= 0
    AND "discountPaisa" >= 0
    AND "taxPaisa" >= 0
    AND "settledPaisa" >= 0
  );

ALTER TABLE "invoice_allocations"
  ADD CONSTRAINT "chk_invoice_allocations_positive" CHECK (
    "amountPaisa" > 0
    AND "setupFeePaisa" >= 0
    AND "subscriptionPaisa" >= 0
    AND "extraBranchPaisa" >= 0
  );

ALTER TABLE "credit_notes"
  ADD CONSTRAINT "chk_credit_notes_positive" CHECK ("amountPaisa" > 0);

ALTER TABLE "payments"
  ADD CONSTRAINT "chk_payments_bounds" CHECK (
    "amountPaisa" > 0
    AND "refundedAmountPaisa" >= 0
    AND "refundedAmountPaisa" <= "amountPaisa"
  );

ALTER TABLE "payment_proofs"
  ADD CONSTRAINT "chk_payment_proofs_positive" CHECK ("claimedAmountPaisa" > 0);

ALTER TABLE "customer_advance_accounts"
  ADD CONSTRAINT "chk_customer_advance_accounts_nonneg" CHECK ("unappliedBalancePaisa" >= 0);

ALTER TABLE "customer_advance_entries"
  ADD CONSTRAINT "chk_customer_advance_entries_bounds" CHECK (
    "amountPaisa" > 0 AND "balanceAfterPaisa" >= 0
  );

ALTER TABLE "refund_records"
  ADD CONSTRAINT "chk_refund_records_positive" CHECK ("amountPaisa" > 0);

ALTER TABLE "payment_reversals"
  ADD CONSTRAINT "chk_payment_reversals_positive" CHECK ("amountPaisa" > 0);

ALTER TABLE "payment_accounts"
  ADD CONSTRAINT "chk_payment_accounts_nonneg" CHECK (
    "openingBalancePaisa" >= 0 AND "balancePaisa" >= 0
  );

ALTER TABLE "account_ledger_entries"
  ADD CONSTRAINT "chk_account_ledger_entries_bounds" CHECK (
    "amountPaisa" > 0 AND "balanceAfterPaisa" >= 0
  );

ALTER TABLE "internal_account_transfers"
  ADD CONSTRAINT "chk_internal_transfers_distinct_positive" CHECK (
    "amountPaisa" > 0 AND "fromAccountId" <> "toAccountId"
  );
