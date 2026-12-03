import React from 'react';

export type NavItem = {
  id: string;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string; size?: number; strokeWidth?: number }>;
  badge?: string | number;
  badgeVariant?: 'rose' | 'amber' | 'emerald' | 'subtle';
  description?: string;
  isImplemented?: boolean;
};

export type NavGroup = {
  id: string;
  title: string;
  items: NavItem[];
};

export type TenantStatus = 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';

export type PlanCode = 'BASIC' | 'STANDARD' | 'PRO';

export interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  plan: PlanCode;
  planName: string;
  monthlyFee: number;
  branchesCount: number;
  status: TenantStatus;
  currentPeriodEnd: string;
  outstandingBalance: number;
}

export interface PaymentProofItem {
  id: string;
  tenantName: string;
  planName: string;
  amount: number;
  bankName: string;
  transactionRef: string;
  submittedAt: string;
  status: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
}

export interface AuditPulseItem {
  id: string;
  action: string;
  entity: string;
  details: string;
  timestamp: string;
  actor: string;
  type: 'tenant' | 'payment' | 'plan' | 'system';
}
