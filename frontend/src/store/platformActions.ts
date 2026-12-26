/**
 * SalonSys SaaS Platform Portal — Reducer Action Types
 */

import {
  Tenant,
  Subscription,
  Invoice,
  Payment,
  PaymentProof,
  CompanyExpense,
  PlatformAuditEvent,
  SubscriptionStatus,
  TenantStatus,
  OnboardTenantPayload,
  PlanCode,
  PlanVersion,
  PlanDraftChanges,
  PlanQuotaChanges,
  FeatureKey,
  ManageSubscriptionLifecyclePayload,
  ChangeSubscriptionPlanPayload,
  CancelScheduledPlanChangePayload,
  AdjustSubscriptionPricePayload,
  ApplyTemporaryDiscountPayload,
  RemoveTemporaryDiscountPayload,
  BulkMigratePlanPricingPayload,
  AccountType,
  ExpenseCategory,
  ExpenseStatus,
} from '../domain/types';
import type { PlatformState } from '../domain/selectors';

export type PlatformAction =
  | { type: 'CREATE_TENANT'; payload: { tenant: Tenant; subscription: Subscription; initialInvoice?: Invoice } }
  | { type: 'ONBOARD_TENANT'; payload: OnboardTenantPayload }
  | { type: 'CREATE_SUBSCRIPTION'; payload: { subscription: Subscription } }
  | { type: 'ISSUE_INVOICE'; payload: { invoice: Invoice } }
  | { type: 'RECORD_PAYMENT'; payload: { payment: Payment; allocation?: { invoiceId: string; amountPaisa: number } } }
  | { type: 'ALLOCATE_PAYMENT'; payload: { paymentId: string; invoiceId: string; amountPaisa: number; actor?: string } }
  | { type: 'RECORD_ADVANCE'; payload: { tenantId: string; paymentId: string; amountPaisa: number; description: string } }
  | { type: 'APPLY_ADVANCE_TO_INVOICE'; payload: { tenantId: string; invoiceId: string; amountPaisa: number; actor?: string } }
  | { type: 'VERIFY_PAYMENT_PROOF'; payload: { proofId: string; receivingAccountId: string; verifiedBy: string } }
  | { type: 'REJECT_PAYMENT_PROOF'; payload: { proofId: string; reason: string; rejectedBy: string } }
  | { type: 'RECORD_EXPENSE'; payload: { expense: CompanyExpense } }
  | {
      type: 'CREATE_EXPENSE';
      payload: {
        category: ExpenseCategory;
        payee: string;
        amountPaisa: number;
        description: string;
        expenseDate: string;
        dueDate?: string;
        referenceNumber?: string;
        status: 'DRAFT' | 'APPROVED' | 'PAID';
        accountId?: string;
        actor: string;
      };
    }
  | {
      type: 'UPDATE_EXPENSE_DRAFT';
      payload: {
        expenseId: string;
        category?: ExpenseCategory;
        payee?: string;
        amountPaisa?: number;
        description?: string;
        expenseDate?: string;
        dueDate?: string;
        referenceNumber?: string;
        actor: string;
      };
    }
  | {
      type: 'APPROVE_EXPENSE';
      payload: {
        expenseId: string;
        actor: string;
      };
    }
  | {
      type: 'PAY_EXPENSE';
      payload: {
        expenseId: string;
        accountId: string;
        amountPaisa: number;
        paymentDate?: string;
        referenceNumber?: string;
        actor: string;
      };
    }
  | {
      type: 'REVERSE_EXPENSE';
      payload: {
        expenseId: string;
        reason: string;
        actor: string;
        recoveryReceived?: boolean;
        recoveryAccountId?: string;
        recoveryReference?: string;
      };
    }
  | { type: 'TRANSFER_ACCOUNTS'; payload: { fromAccountId: string; toAccountId: string; amountPaisa: number; reason: string; actor: string } }
  | {
      type: 'CREATE_PAYMENT_ACCOUNT';
      payload: {
        name: string;
        type: AccountType;
        accountNumberMasked: string;
        bankName?: string;
        openingBalancePaisa: number;
        actor: string;
      };
    }
  | {
      type: 'UPDATE_PAYMENT_ACCOUNT';
      payload: {
        accountId: string;
        name: string;
        accountNumberMasked: string;
        bankName?: string;
        actor: string;
      };
    }
  | {
      type: 'TOGGLE_PAYMENT_ACCOUNT_STATUS';
      payload: {
        accountId: string;
        isActive: boolean;
        reason?: string;
        actor: string;
      };
    }
  | { type: 'UPDATE_SUBSCRIPTION_STATUS'; payload: { subscriptionId: string; status: SubscriptionStatus; reason?: string } }
  | { type: 'UPDATE_TENANT_STATUS'; payload: { tenantId: string; status: TenantStatus; reason: string; actor: string } }
  | { type: 'MANAGE_SUBSCRIPTION_LIFECYCLE'; payload: ManageSubscriptionLifecyclePayload }
  | { type: 'APPLY_CREDIT_NOTE'; payload: { invoiceId: string; amountPaisa: number; reason: string; actor: string; targetPurpose?: 'SETUP_FEE' | 'SUBSCRIPTION' } }
  | {
      type: 'RECORD_REFUND';
      payload: {
        tenantId?: string;
        accountId: string;
        amountPaisa: number;
        reason: string;
        actor: string;
        refundType: 'PAYMENT_REFUND' | 'INVOICE_REFUND' | 'ADVANCE_REFUND';
        paymentId?: string;
        invoiceId?: string;
        date?: string;
      };
    }
  | { type: 'REVERSE_TRANSACTION'; payload: { paymentId: string; reason: string; actor: string } }
  | { type: 'RECORD_AUDIT_EVENT'; payload: { event: PlatformAuditEvent } }
  | { type: 'SET_SIMULATION_DATE'; payload: { newDate: string } }
  | { type: 'ADVANCE_SIMULATION_DAYS'; payload: { days: number } }
  | { type: 'EVALUATE_SUBSCRIPTION_LIFECYCLE'; payload?: { asOfDate?: string } }
  | { type: 'CREATE_PLAN_DRAFT'; payload: { planCode: PlanCode; actor?: string } }
  | { type: 'UPDATE_PLAN_DRAFT'; payload: { planCode: PlanCode; draft: PlanDraftChanges } }
  | { type: 'UPDATE_PLAN_ENTITLEMENTS_DRAFT'; payload: { planCode: PlanCode; allowedModules: FeatureKey[]; actor?: string } }
  | {
      type: 'UPDATE_PLAN_QUOTAS_DRAFT';
      payload: {
        planCode: PlanCode;
        quotas?: PlanQuotaChanges;
        maxBranches?: number;
        maxStaff?: number;
        maxDevices?: number;
        actor?: string;
      };
    }
  | { type: 'DISCARD_PLAN_DRAFT'; payload: { planCode: PlanCode } }
  | {
      type: 'PUBLISH_PLAN_VERSION';
      payload: {
        planCode: PlanCode;
        effectiveFrom: string;
        changeReason: string;
        actor?: string;
        draftChanges?: PlanDraftChanges;
        entitlementChanges?: FeatureKey[];
        quotaChanges?: PlanQuotaChanges;
      };
    }
  | { type: 'ARCHIVE_PLAN_FOR_NEW_SIGNUPS'; payload: { planCode: PlanCode; actor?: string; reason?: string } }
  | { type: 'CHANGE_SUBSCRIPTION_PLAN'; payload: ChangeSubscriptionPlanPayload }
  | { type: 'CANCEL_SCHEDULED_PLAN_CHANGE'; payload: CancelScheduledPlanChangePayload }
  | { type: 'ADJUST_SUBSCRIPTION_PRICE'; payload: AdjustSubscriptionPricePayload }
  | { type: 'APPLY_TEMPORARY_DISCOUNT'; payload: ApplyTemporaryDiscountPayload }
  | { type: 'REMOVE_TEMPORARY_DISCOUNT'; payload: RemoveTemporaryDiscountPayload }
  | { type: 'BULK_MIGRATE_PLAN_PRICING'; payload: BulkMigratePlanPricingPayload }
  | {
      type: 'CREATE_GL_ACCOUNT';
      payload: {
        code: string;
        name: string;
        category: import('../domain/types').GLAccountCategory;
        subCategory: import('../domain/types').GLAccountSubCategory;
        normalBalance: import('../domain/types').NormalBalance;
        description: string;
        actor?: string;
      };
    }
  | {
      type: 'UPDATE_GL_ACCOUNT';
      payload: {
        code: string;
        name?: string;
        description?: string;
        isActive?: boolean;
        actor?: string;
      };
    }
  | {
      type: 'UPDATE_SYSTEM_SETTINGS';
      payload: {
        settings: {
          companyProfile?: Partial<import('../domain/types').CompanyProfile>;
          regional?: Partial<import('../domain/types').RegionalSettings>;
          taxAndDiscounts?: Partial<import('../domain/types').TaxAndDiscountPolicy>;
          billingDefaults?: Partial<import('../domain/types').BillingDefaultSettings>;
          invoicePreferences?: Partial<import('../domain/types').InvoiceStatementPreferences>;
          paymentPreferences?: Partial<import('../domain/types').PaymentAccountPreferences>;
        };
        actor?: string;
        reason?: string;
      };
    }
  | {
      type: 'RESET_SYSTEM_SETTINGS';
      payload?: { actor?: string; reason?: string };
    }
  | {
      type: 'ADD_PORTAL_USER';
      payload: {
        user: Partial<Omit<import('../domain/types').PortalUser, 'id' | 'createdAt' | 'updatedAt'>> & {
          name: string;
          email: string;
          role: import('../domain/types').PortalRole;
        };
        actor?: string;
        reason?: string;
      };
    }
  | {
      type: 'UPDATE_PORTAL_USER';
      payload: {
        userId: string;
        updates: Partial<Pick<import('../domain/types').PortalUser, 'name' | 'email' | 'username' | 'role' | 'department' | 'phone' | 'mfaEnabled' | 'notes'>>;
        actor?: string;
        reason?: string;
      };
    }
  | {
      type: 'UPDATE_USER_STATUS';
      payload: {
        userId: string;
        status: import('../domain/types').UserStatus;
        reason: string;
        actor?: string;
      };
    }
  | {
      type: 'REISSUE_USER_INVITATION';
      payload: {
        userId: string;
        actor?: string;
      };
    }
  | {
      type: 'UPDATE_ROLE_PERMISSIONS';
      payload: {
        role: import('../domain/types').PortalRole;
        permissions: Record<import('../domain/types').ModulePermissionKey, import('../domain/types').ModuleActionPermissions>;
        actor?: string;
        reason?: string;
      };
    }
  | {
      type: 'RESET_ROLE_PERMISSIONS';
      payload?: {
        role?: import('../domain/types').PortalRole;
        actor?: string;
      };
    }
  | {
      type: 'SWITCH_ACTIVE_DEMO_USER';
      payload: {
        userId: string;
      };
    }
  | {
      type: 'ADD_INFRASTRUCTURE_PROVIDER';
      payload: {
        provider: import('../domain/types/infrastructure').InfrastructureProvider;
        actor?: string;
      };
    }
  | {
      type: 'UPDATE_INFRASTRUCTURE_PROVIDER';
      payload: {
        providerId: string;
        updates: Partial<import('../domain/types/infrastructure').InfrastructureProvider>;
        actor?: string;
      };
    }
  | {
      type: 'TEST_PROVIDER_CONNECTION';
      payload: {
        providerId: string;
        actor?: string;
      };
    }
  | {
      type: 'MAP_SALON_DOMAIN';
      payload: {
        tenantId: string;
        domain: string;
        isPrimary?: boolean;
        actor?: string;
      };
    }
  | {
      type: 'VERIFY_SALON_DOMAIN_DNS';
      payload: {
        domainId: string;
        actor?: string;
      };
    }
  | {
      type: 'SUSPEND_SALON_DOMAIN';
      payload: {
        domainId: string;
        reason: string;
        actor?: string;
      };
    }
  | {
      type: 'ACTIVATE_SALON_DOMAIN';
      payload: {
        domainId: string;
        actor?: string;
      };
    }
  | {
      type: 'RELEASE_SALON_DOMAIN';
      payload: {
        domainId: string;
        reason?: string;
        actor?: string;
      };
    }
  | {
      type: 'DEPLOY_HOSTING_ENVIRONMENT';
      payload: {
        environmentId: string;
        deploymentReference: string;
        actor?: string;
      };
    }
  | { type: 'COMMIT_VALIDATED_STATE'; payload: { nextState: PlatformState; actionType: string; timestamp: string } }
  | { type: 'HYDRATE_FROM_BACKEND'; payload: Partial<PlatformState> }
  | { type: 'RESET_DEMO_DATA' };
