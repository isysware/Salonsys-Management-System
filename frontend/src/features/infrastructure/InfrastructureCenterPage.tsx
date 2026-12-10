/**
 * SalonSys SaaS Platform Portal — Infrastructure Management Center
 *
 * Batch 10H: Hosting, Domains & Infrastructure Management
 *
 * Centralized governance for:
 * - Provider connections (Namecheap, Cloudflare, Vercel, cPanel/WHM)
 * - Multi-tenant shared SaaS edge cluster environments
 * - Salon default subdomains ({slug}.salonsys.pk) and custom domain mappings
 * - DNS record instructions, ownership verification, and Let's Encrypt SSL lifecycle
 * - Domain suspension and release workflows with strict billing isolation
 * - Zero secrets stored on client (mock-simulated diagnostics only)
 */

import React, { useState, useMemo } from 'react';
import {
  Globe,
  Server,
  ShieldCheck,
  ShieldAlert,
  Layers,
  Search,
  Filter,
  ExternalLink,
  Plus,
  RefreshCw,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Rocket,
  Info,
  Copy,
  Check,
  Activity,
  Cpu,
  Power,
  Trash2,
  ChevronRight,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  selectInfrastructureProviders,
  selectHostingEnvironments,
  selectSalonDomains,
  selectInfrastructureLogs,
  selectInfrastructureKPIs,
} from '../../domain/selectors';
import { VelvetStatCard } from '../../components/ui/VelvetStatCard';
import {
  SalonDomainMapping,
  InfrastructureProvider,
  HostingEnvironment,
  InfrastructureActivityLog,
  DomainType,
  DomainVerificationStatus,
  DomainLifecycleStatus,
} from '../../domain/types/infrastructure';
import { MapCustomDomainModal } from './MapCustomDomainModal';
import { DnsInstructionsModal } from './DnsInstructionsModal';
import { ConfigureProviderModal } from './ConfigureProviderModal';
import { DeployEnvironmentModal } from './DeployEnvironmentModal';
import { ConfirmActionModal, DomainActionType } from './ConfirmActionModal';

type InfrastructureTab = 'domains' | 'providers' | 'environments' | 'activity';

export function InfrastructureCenterPage() {
  const { state, dispatch } = usePlatformStore();

  const providers = selectInfrastructureProviders(state);
  const environments = selectHostingEnvironments(state);
  const domains = selectSalonDomains(state);
  const activityLogs = selectInfrastructureLogs(state);
  const kpis = selectInfrastructureKPIs(state);

  // Active Tab
  const [activeTab, setActiveTab] = useState<InfrastructureTab>('domains');

  // Search & Filters for Domains
  const [domainSearch, setDomainSearch] = useState<string>('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');

  // Activity Logs Filter
  const [logCategoryFilter, setLogCategoryFilter] = useState<string>('ALL');

  // Modals State
  const [isMapDomainOpen, setIsMapDomainOpen] = useState<boolean>(false);
  const [selectedDnsDomain, setSelectedDnsDomain] = useState<SalonDomainMapping | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<InfrastructureProvider | null>(null);
  const [selectedDeployEnv, setSelectedDeployEnv] = useState<HostingEnvironment | null>(null);
  const [confirmDomainAction, setConfirmDomainAction] = useState<{
    domain: SalonDomainMapping;
    actionType: DomainActionType;
  } | null>(null);

  // Toast Feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedDomainId, setCopiedDomainId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleCopyLink = (url: string, id: string) => {
    navigator.clipboard.writeText(`https://${url}`);
    setCopiedDomainId(id);
    setTimeout(() => setCopiedDomainId(null), 2000);
    showToast(`Copied https://${url} to clipboard`);
  };

  // Filtered Domains
  const filteredDomains = useMemo(() => {
    return domains.filter((d) => {
      const matchesSearch =
        d.domain.toLowerCase().includes(domainSearch.toLowerCase()) ||
        d.tenantName.toLowerCase().includes(domainSearch.toLowerCase()) ||
        d.tenantSlug.toLowerCase().includes(domainSearch.toLowerCase());

      const matchesType =
        selectedTypeFilter === 'ALL' || d.domainType === selectedTypeFilter;

      const matchesStatus =
        selectedStatusFilter === 'ALL' ||
        (selectedStatusFilter === 'VERIFIED' && d.verificationStatus === 'VERIFIED') ||
        (selectedStatusFilter === 'PENDING_DNS' && d.verificationStatus === 'PENDING_DNS') ||
        (selectedStatusFilter === 'SUSPENDED' && d.lifecycleStatus === 'SUSPENDED');

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [domains, domainSearch, selectedTypeFilter, selectedStatusFilter]);

  // Filtered Activity Logs
  const filteredLogs = useMemo(() => {
    if (logCategoryFilter === 'ALL') return activityLogs;
    return activityLogs.filter((log) => log.category === logCategoryFilter);
  }, [activityLogs, logCategoryFilter]);

  return (
    <div className="space-y-6 pb-12 animate-fadeIn">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Hosting & Domains
            </h1>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#B82E69]/10 text-[#801D48] border border-[#B82E69]/20">
              Batch 10H
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Cloud infrastructure providers, multi-tenant app environments, salon custom domains and SSL certs
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              if (providers[0]) setSelectedProvider(providers[0]);
            }}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-slate-500" />
            <span>Test Connections</span>
          </button>
          <button
            onClick={() => setIsMapDomainOpen(true)}
            className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#B82E69] to-[#801D48] hover:opacity-95 rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Map Custom Domain</span>
          </button>
        </div>
      </div>

      {/* 2. Toast Alert */}
      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-800 font-medium animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-700 hover:text-emerald-900 text-xs font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* 3. Rose Velvet KPI Cards (4/2/1 Responsive Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <VelvetStatCard
          title="Total Active Domains"
          value={kpis.totalDomains}
          subtitle={`${kpis.totalSubdomains} subdomains • ${kpis.totalDomains - kpis.totalSubdomains} custom`}
          icon={Globe}
          gradient="rose"
        />
        <VelvetStatCard
          title="Verified Custom Domains"
          value={kpis.verifiedCustomDomains}
          subtitle={`${kpis.pendingDnsCount} pending DNS propagation`}
          icon={ShieldCheck}
          gradient="wine"
        />
        <VelvetStatCard
          title="Multi-Tenant Clusters"
          value={kpis.activeEnvironments}
          subtitle="Production Edge + Staging Sandbox"
          icon={Layers}
          gradient="deep"
        />
        <VelvetStatCard
          title="Connected Providers (Simulated)"
          value={kpis.configuredProvidersCount}
          subtitle="Namecheap, Cloudflare, Vercel, cPanel"
          icon={Server}
          gradient="plum"
        />
      </div>

      {/* 4. Architecture & Security Compliance Banner */}
      <div className="bg-gradient-to-r from-[#FAF8F9] to-white border border-[#B82E69]/20 rounded-2xl p-4.5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#B82E69]/10 text-[#B82E69] flex items-center justify-center shrink-0 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold text-[#801D48] uppercase tracking-wider">
                Multi-Tenant Anycast Edge Architecture
              </h4>
              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                Zero-Secret Client Compliance
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              All salon client subdomains and branded custom domains route through SalonSys Anycast edge proxies. Salons share resilient multi-tenant cluster resources without individual server overhead. No real credentials or API tokens are stored in the browser.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
          <span className="text-[11px] font-mono font-semibold text-slate-500 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
            SSL: Auto Let's Encrypt
          </span>
          <span className="text-[11px] font-mono font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200">
            Cluster: Simulated Active (Demo Sandbox)
          </span>
        </div>
      </div>

      {/* 5. Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab('domains')}
          className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'domains'
              ? 'border-[#B82E69] text-[#B82E69]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Salon Domains & Subdomains</span>
          <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full">
            {domains.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('providers')}
          className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'providers'
              ? 'border-[#B82E69] text-[#B82E69]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Server className="w-4 h-4" />
          <span>Cloud Providers</span>
          <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full">
            {providers.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('environments')}
          className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'environments'
              ? 'border-[#B82E69] text-[#B82E69]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Hosting & Deployments</span>
          <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full">
            {environments.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('activity')}
          className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'activity'
              ? 'border-[#B82E69] text-[#B82E69]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Activity Logs & Audit</span>
          <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full">
            {activityLogs.length}
          </span>
        </button>
      </div>

      {/* 6. TAB CONTENT */}

      {/* TAB A: SALON DOMAINS */}
      {activeTab === 'domains' && (
        <div className="space-y-4">
          {/* Search & Filters Bar */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by domain, salon name, or slug..."
                value={domainSearch}
                onChange={(e) => setDomainSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Type Filter */}
              <select
                value={selectedTypeFilter}
                onChange={(e) => setSelectedTypeFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20"
              >
                <option value="ALL">All Types</option>
                <option value="CUSTOM_DOMAIN">Custom Domains Only</option>
                <option value="SAAS_SUBDOMAIN">SaaS Subdomains Only</option>
              </select>

              {/* Status Filter */}
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20"
              >
                <option value="ALL">All Statuses</option>
                <option value="VERIFIED">Verified & Active</option>
                <option value="PENDING_DNS">Pending DNS Verification</option>
                <option value="SUSPENDED">Suspended Domains</option>
              </select>
            </div>
          </div>

          {/* Domains Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Domain & Salon</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">DNS Verification</th>
                    <th className="py-3 px-3">SSL Certificate</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDomains.map((dom) => {
                    const isCustom = dom.domainType === 'CUSTOM_DOMAIN';
                    const isVerified = dom.verificationStatus === 'VERIFIED';
                    const isSuspended = dom.lifecycleStatus === 'SUSPENDED';

                    return (
                      <tr
                        key={dom.id}
                        className={`hover:bg-slate-50/60 transition-colors ${
                          isSuspended ? 'bg-amber-50/30' : ''
                        }`}
                      >
                        {/* Domain & Salon */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isCustom
                                  ? 'bg-[#B82E69]/10 text-[#801D48]'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              <Globe className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-900 font-mono text-xs">
                                  {dom.domain}
                                </span>
                                {dom.isPrimary && (
                                  <span className="text-[10px] font-bold bg-[#FAF8F9] text-[#801D48] border border-[#B82E69]/30 px-1.5 py-0.2 rounded">
                                    Primary
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {dom.tenantName} ({dom.tenantSlug})
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Type */}
                        <td className="py-3 px-3">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                              isCustom
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {isCustom ? 'Custom Domain' : 'SaaS Subdomain'}
                          </span>
                        </td>

                        {/* DNS Verification */}
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                              isVerified
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : dom.verificationStatus === 'PENDING_DNS'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {isVerified ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Clock className="w-3 h-3 text-amber-600" />
                            )}
                            {dom.verificationStatus.replace('_', ' ')}
                          </span>
                        </td>

                        {/* SSL Status */}
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                              dom.sslStatus === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Lock className="w-3 h-3" />
                            {dom.sslStatus}
                          </span>
                        </td>

                        {/* Lifecycle Status */}
                        <td className="py-3 px-3">
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                              isSuspended
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {dom.lifecycleStatus}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Copy Link */}
                            <button
                              onClick={() => handleCopyLink(dom.domain, dom.id)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                              title="Copy URL"
                            >
                              {copiedDomainId === dom.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>

                            {/* DNS Instructions Modal */}
                            <button
                              onClick={() => setSelectedDnsDomain(dom)}
                              className="px-2 py-1 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                            >
                              DNS Instructions
                            </button>

                            {/* Verify Now (if pending) */}
                            {!isVerified && (
                              <button
                                onClick={() => {
                                  dispatch({
                                    type: 'VERIFY_SALON_DOMAIN_DNS',
                                    payload: {
                                      domainId: dom.id,
                                      actor: state.currentPortalUser?.name || 'Super Administrator',
                                    },
                                  });
                                  showToast(`DNS verified and SSL certificate issued for ${dom.domain}`);
                                }}
                                className="px-2 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                              >
                                Verify Now
                              </button>
                            )}

                            {/* Suspend / Reactivate for Custom Domains */}
                            {isCustom && (
                              <button
                                onClick={() =>
                                  setConfirmDomainAction({
                                    domain: dom,
                                    actionType: isSuspended ? 'ACTIVATE' : 'SUSPEND',
                                  })
                                }
                                className={`p-1.5 rounded-lg transition-colors ${
                                  isSuspended
                                    ? 'text-emerald-600 hover:bg-emerald-50'
                                    : 'text-amber-600 hover:bg-amber-50'
                                }`}
                                title={isSuspended ? 'Reactivate Domain' : 'Suspend Domain Routing'}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Release Custom Domain */}
                            {isCustom && (
                              <button
                                onClick={() =>
                                  setConfirmDomainAction({
                                    domain: dom,
                                    actionType: 'RELEASE',
                                  })
                                }
                                className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Release Domain Mapping"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredDomains.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No domains found matching the current search and filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB B: CLOUD PROVIDERS */}
      {activeTab === 'providers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {providers.map((prv) => (
              <div
                key={prv.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#FAF8F9] text-[#B82E69] border border-[#B82E69]/20 flex items-center justify-center font-bold">
                      {prv.providerType.slice(0, 2)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{prv.name}</h3>
                      <p className="text-xs text-slate-500">
                        {prv.accountLabel} • {prv.environment}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {prv.status === 'MOCK_CONFIGURED' ? 'Simulated Active' : prv.status}
                  </span>
                </div>

                {/* Roles */}
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {prv.roles.map((role) => (
                    <span
                      key={role}
                      className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-medium"
                    >
                      {role.replace('_', ' ')}
                    </span>
                  ))}
                </div>

                {/* Metadata Coordinates */}
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-1.5 font-mono text-[11px]">
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans text-slate-400">Endpoint:</span>
                    <span className="truncate max-w-[240px] text-slate-800">{prv.apiEndpoint}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans text-slate-400">Verified:</span>
                    <span className="text-slate-800">{prv.lastVerifiedAt || 'Simulated'}</span>
                  </div>
                </div>

                {/* Provider Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Info className="w-3 h-3" />
                    Mock Adapter
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSelectedProvider(prv)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                    >
                      Inspect Details
                    </button>
                    <button
                      onClick={() => {
                        dispatch({
                          type: 'TEST_PROVIDER_CONNECTION',
                          payload: {
                            providerId: prv.id,
                            actor: state.currentPortalUser?.name || 'Super Administrator',
                          },
                        });
                        showToast(`Mock connection verified for ${prv.name}`);
                      }}
                      className="px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#B82E69] to-[#801D48] hover:opacity-90 rounded-xl transition-all shadow-sm"
                    >
                      Test Ping
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB C: HOSTING & DEPLOYMENTS */}
      {activeTab === 'environments' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {environments.map((env) => (
              <div
                key={env.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{env.name}</h3>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {env.environmentType}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Provider: {env.providerReference} • {env.assignedTenantCount} Salons Routed
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {env.healthStatus}
                  </span>
                </div>

                {/* Architecture Highlights */}
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Active Release Tag:</span>
                    <span className="font-mono font-bold text-slate-900">{env.deploymentReference}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Last Rollout:</span>
                    <span className="text-slate-700">{env.lastDeployedAt}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Edge Domain Target:</span>
                    <span className="font-mono text-slate-700">cname.salonsys.pk</span>
                  </div>
                </div>

                {/* Environment Deployment Action */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-500">Zero-downtime rolling updates</span>
                  <button
                    onClick={() => setSelectedDeployEnv(env)}
                    className="px-3.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#B82E69] to-[#801D48] hover:opacity-90 rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    Deploy Release
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB D: ACTIVITY LOGS */}
      {activeTab === 'activity' && (
        <div className="space-y-4">
          <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              Audit Trail ({filteredLogs.length} events logged)
            </span>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Filter Category:</span>
              <select
                value={logCategoryFilter}
                onChange={(e) => setLogCategoryFilter(e.target.value)}
                className="px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none"
              >
                <option value="ALL">All Categories</option>
                <option value="DOMAIN">Domain Changes</option>
                <option value="DNS">DNS Checks</option>
                <option value="PROVIDER">Provider Events</option>
                <option value="DEPLOYMENT">Deployments</option>
              </select>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
            {filteredLogs.map((log: InfrastructureActivityLog) => (
              <div key={log.id} className="p-4 hover:bg-slate-50/60 transition-colors text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{log.summary}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                        {log.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Actor: <span className="font-semibold text-slate-700">{log.actor}</span> • Action: {log.action}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        log.status === 'SUCCESS'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {log.status}
                    </span>
                    <span className="block text-[11px] text-slate-400 mt-1 font-mono">
                      {log.timestamp}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODALS */}
      <MapCustomDomainModal
        isOpen={isMapDomainOpen}
        onClose={() => setIsMapDomainOpen(false)}
        onDomainMapped={(domainName) => showToast(`Custom domain ${domainName} successfully mapped!`)}
      />

      <DnsInstructionsModal
        domain={selectedDnsDomain}
        isOpen={!!selectedDnsDomain}
        onClose={() => setSelectedDnsDomain(null)}
        onVerified={() => showToast('DNS verified and SSL certificate provisioned!')}
      />

      <ConfigureProviderModal
        provider={selectedProvider}
        isOpen={!!selectedProvider}
        onClose={() => setSelectedProvider(null)}
        onConnectionTested={() => showToast('Provider connection ping verified.')}
      />

      <DeployEnvironmentModal
        environment={selectedDeployEnv}
        isOpen={!!selectedDeployEnv}
        onClose={() => setSelectedDeployEnv(null)}
        onDeployed={() => showToast('Cluster deployment rollout executed successfully.')}
      />

      <ConfirmActionModal
        domain={confirmDomainAction?.domain || null}
        actionType={confirmDomainAction?.actionType || null}
        isOpen={!!confirmDomainAction}
        onClose={() => setConfirmDomainAction(null)}
        onSuccess={() => showToast('Domain status updated successfully.')}
      />
    </div>
  );
}
