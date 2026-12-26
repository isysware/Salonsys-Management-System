import {
  LayoutDashboard,
  Building2,
  UserPlus,
  Layers,
  FileCheck2,
  Receipt,
  FileSearch,
  BookOpen,
  Landmark,
  BarChart3,
  SlidersHorizontal,
  ShieldCheck,
  History,
  Server,
} from 'lucide-react';
import { NavGroup } from '../types';

export const NAVIGATION_GROUPS: NavGroup[] = [
  {
    id: 'platform-overview',
    title: 'Platform Overview',
    items: [
      {
        id: 'executive-dashboard',
        label: 'Executive Dashboard',
        path: '/dashboard',
        icon: LayoutDashboard,
        description: 'Consolidated SaaS health, executive KPI overview, and growth analytics',
        isImplemented: true,
      },
    ],
  },
  {
    id: 'salon-clients',
    title: 'Salon Clients',
    items: [
      {
        id: 'all-salons',
        label: 'All Salons & Tenants',
        path: '/tenants',
        icon: Building2,
        description: 'Client roster, salon profiles, branch quotas and contact directory',
        isImplemented: true,
      },
      {
        id: 'onboard-salon',
        label: 'Onboard New Salon',
        path: '/tenants/new',
        icon: UserPlus,
        description: '6-step atomic salon company provisioning wizard',
        isImplemented: true,
      },
    ],
  },
  {
    id: 'plans-subscriptions',
    title: 'Plans & Subscriptions',
    items: [
      {
        id: 'plans-builder',
        label: 'SaaS Plans & Feature Builder',
        path: '/plans',
        icon: Layers,
        description: 'Commercial catalogue, immutable versions and 20-feature entitlement flags',
        isImplemented: true,
      },
      {
        id: 'subscriptions-register',
        label: 'Subscriptions & Renewals',
        path: '/subscriptions',
        icon: FileCheck2,
        description: 'Active client contracts, billing anchors, anniversary renewals, and service timelines',
        isImplemented: true,
      },
    ],
  },
  {
    id: 'billing-collections',
    title: 'Billing & Collections',
    items: [
      {
        id: 'invoice-center',
        label: 'Invoices & Payments',
        path: '/billing/invoices',
        icon: Receipt,
        description: 'Unified commercial billing register, payment collections, aging and client receipts',
        isImplemented: true,
      },
      {
        id: 'payment-proofs',
        label: 'Payment Proof Verification',
        path: '/billing/proofs',
        icon: FileSearch,
        description: 'Split-screen bank transfer slip review and 1-click verification desk',
        isImplemented: true,
      },
    ],
  },
  {
    id: 'finance-accounts',
    title: 'Finance & Accounts',
    items: [
      {
        id: 'client-ledgers',
        label: 'Client Ledgers',
        path: '/finance/client-ledgers',
        icon: BookOpen,
        description: 'Debits, credits, unapplied customer advances and running balance khata',
        isImplemented: true,
      },
      {
        id: 'payment-accounts',
        label: 'Payment Accounts & Ledgers',
        path: '/finance/accounts',
        icon: Landmark,
        description: 'Company bank accounts, cash registers, digital wallets and double-entry transaction ledgers',
        isImplemented: true,
      },
    ],
  },
  {
    id: 'reporting',
    title: 'Reporting',
    items: [
      {
        id: 'reports-center',
        label: 'Reports & Analytics Center',
        path: '/reports',
        icon: BarChart3,
        description: 'Comprehensive business intelligence, SaaS metrics, and audited financial statements',
        isImplemented: true,
      },
    ],
  },
  {
    id: 'hosting-domains',
    title: 'Hosting & Domains',
    items: [
      {
        id: 'infrastructure-center',
        label: 'Infrastructure & Domains',
        path: '/infrastructure',
        icon: Server,
        description: 'Multi-tenant edge clusters, Namecheap/Cloudflare/Vercel providers, salon subdomains & SSL',
        isImplemented: true,
      },
    ],
  },
  {
    id: 'administration',
    title: 'Administration',
    items: [
      {
        id: 'company-settings',
        label: 'System Settings',
        path: '/settings',
        icon: SlidersHorizontal,
        description: 'Company profile, invoice branding, billing rules and simulation date',
        isImplemented: true,
      },
      {
        id: 'portal-users',
        label: 'Portal Users & Roles',
        path: '/users',
        icon: ShieldCheck,
        description: 'iSysware admin team, role privileges and access security controls',
        isImplemented: true,
      },
      {
        id: 'platform-audit',
        label: 'Platform Audit Logs',
        path: '/audit',
        icon: History,
        description: 'Immutable forensic event log of all administrative actions and changes',
        isImplemented: true,
      },
    ],
  },
];

// Helper to get active navigation item ID using longest prefix match
export function getActiveNavItemId(pathname: string): string | null {
  if (pathname === '/' || pathname === '/dashboard' || pathname === '/analytics') {
    return 'executive-dashboard';
  }
  if (pathname === '/subscriptions/renewals') {
    return 'subscriptions-register';
  }
  if (pathname === '/billing/payments' || pathname === '/billing/receivables' || pathname === '/billing/generate') {
    return 'invoice-center';
  }
  if (pathname === '/finance/transactions') {
    return 'payment-accounts';
  }
  if (pathname === '/finance/adjustments') {
    return 'client-ledgers';
  }
  if (pathname === '/tenants/lifecycle') {
    return 'all-salons';
  }
  if (pathname.startsWith('/reports')) {
    return 'reports-center';
  }

  let bestMatchId: string | null = null;
  let bestMatchLength = 0;

  for (const group of NAVIGATION_GROUPS) {
    for (const item of group.items) {
      if (item.path === '/dashboard') continue;
      if (pathname === item.path) {
        return item.id;
      }
      if (pathname.startsWith(`${item.path}/`) && item.path.length > bestMatchLength) {
        bestMatchId = item.id;
        bestMatchLength = item.path.length;
      }
    }
  }

  return bestMatchId;
}

// Helper to find navigation item by path
export function findNavItemByPath(pathname: string) {
  if (pathname === '/' || pathname === '/dashboard' || pathname === '/analytics') {
    const group = NAVIGATION_GROUPS[0];
    const item = group.items[0];
    return { item, group };
  }
  if (pathname === '/subscriptions/renewals') {
    const subGroup = NAVIGATION_GROUPS.find((g) => g.id === 'plans-subscriptions')!;
    const subItem = subGroup.items.find((i) => i.id === 'subscriptions-register')!;
    return { item: subItem, group: subGroup };
  }
  if (pathname === '/billing/payments' || pathname === '/billing/receivables' || pathname === '/billing/generate') {
    const billingGroup = NAVIGATION_GROUPS.find((g) => g.id === 'billing-collections')!;
    const invoiceItem = billingGroup.items.find((i) => i.id === 'invoice-center')!;
    return { item: invoiceItem, group: billingGroup };
  }
  if (pathname === '/finance/transactions') {
    const financeGroup = NAVIGATION_GROUPS.find((g) => g.id === 'finance-accounts')!;
    const accountsItem = financeGroup.items.find((i) => i.id === 'payment-accounts')!;
    return { item: accountsItem, group: financeGroup };
  }
  if (pathname === '/finance/adjustments') {
    const financeGroup = NAVIGATION_GROUPS.find((g) => g.id === 'finance-accounts')!;
    const clientLedgersItem = financeGroup.items.find((i) => i.id === 'client-ledgers')!;
    return { item: clientLedgersItem, group: financeGroup };
  }
  if (pathname.startsWith('/reports')) {
    const reportGroup = NAVIGATION_GROUPS.find((g) => g.id === 'reporting')!;
    const reportItem = reportGroup.items.find((i) => i.id === 'reports-center')!;
    return { item: reportItem, group: reportGroup };
  }

  // 1. Exact match first
  for (const group of NAVIGATION_GROUPS) {
    for (const item of group.items) {
      if (item.path === pathname) {
        return { item, group };
      }
    }
  }

  // 2. Longest prefix match next
  let bestResult: { item: (typeof NAVIGATION_GROUPS)[0]['items'][0]; group: (typeof NAVIGATION_GROUPS)[0] } | null = null;
  let bestLength = 0;

  for (const group of NAVIGATION_GROUPS) {
    for (const item of group.items) {
      if (item.path !== '/dashboard' && pathname.startsWith(`${item.path}/`)) {
        if (item.path.length > bestLength) {
          bestResult = { item, group };
          bestLength = item.path.length;
        }
      }
    }
  }

  return bestResult;
}
