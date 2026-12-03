/**
 * SalonSys SaaS Platform Portal — Portal Users & Roles Management
 * 
 * Centralized platform user roster, role permissions matrix,
 * Super Admin protection safeguards, and simulated credential management.
 * 
 * Batch 10B Feature.
 */

import React, { useState, useMemo } from 'react';
import {
  Users,
  ShieldAlert,
  ShieldCheck,
  Layers,
  KeyRound,
  UserPlus,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Mail,
  Key,
  Edit3,
  UserX,
  Ban,
  Check,
  X,
  Copy,
  Info,
  RotateCcw,
  Save,
  ChevronDown,
  Sparkles,
  Shield,
  Eye,
  PlusCircle,
  FileCheck,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  selectPortalUsers,
  selectRolePermissions,
  selectCurrentPortalUser,
  selectUserCounts,
  selectHasPermission,
} from '../../domain/selectors';
import {
  PortalUser,
  PortalRole,
  UserStatus,
  ModulePermissionKey,
  PermissionAction,
  ROLE_META,
  MODULE_META,
  DEFAULT_ROLE_PERMISSIONS,
  canManageUser,
} from '../../domain/constants/portalUsers';

type TabView = 'USER_DIRECTORY' | 'ROLE_PERMISSIONS' | 'GOVERNANCE_RULES';

export function PortalUsersPage() {
  const { state, dispatch } = usePlatformStore();
  const users = selectPortalUsers(state);
  const rolePermissions = selectRolePermissions(state);
  const currentActor = selectCurrentPortalUser(state);
  const userCounts = selectUserCounts(state);

  // Tab State
  const [activeTab, setActiveTab] = useState<TabView>('USER_DIRECTORY');

  // Filters State
  const [statusFilter, setStatusFilter] = useState<'ALL' | UserStatus>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PortalRole>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals State
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PortalUser | null>(null);
  const [statusChangeTarget, setStatusChangeTarget] = useState<{ user: PortalUser; newStatus: UserStatus } | null>(null);
  const [invitationTarget, setInvitationTarget] = useState<PortalUser | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Toast / Feedback
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Role Permissions Tab State
  const [selectedRoleForMatrix, setSelectedRoleForMatrix] = useState<PortalRole>('ADMIN');
  const [draftMatrixPermissions, setDraftMatrixPermissions] = useState<Record<PortalRole, Record<ModulePermissionKey, any>>>(() => {
    const copy: Record<string, any> = {};
    Object.keys(rolePermissions).forEach((r) => {
      copy[r] = JSON.parse(JSON.stringify(rolePermissions[r as PortalRole].permissions));
    });
    return copy as Record<PortalRole, Record<ModulePermissionKey, any>>;
  });

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Filtered Users List
  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      // Status filter
      if (statusFilter !== 'ALL' && user.status !== statusFilter) return false;
      // Role filter
      if (roleFilter !== 'ALL' && user.role !== roleFilter) return false;
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = user.name.toLowerCase().includes(q);
        const matchesEmail = user.email.toLowerCase().includes(q);
        const matchesUsername = user.username.toLowerCase().includes(q);
        const matchesDepartment = user.department.toLowerCase().includes(q);
        if (!matchesName && !matchesEmail && !matchesUsername && !matchesDepartment) return false;
      }
      return true;
    });
  }, [users, statusFilter, roleFilter, searchQuery]);

  // Check if role permissions matrix is dirty
  const isMatrixDirty = useMemo(() => {
    const currentForRole = rolePermissions[selectedRoleForMatrix].permissions;
    const draftForRole = draftMatrixPermissions[selectedRoleForMatrix];
    return JSON.stringify(currentForRole) !== JSON.stringify(draftForRole);
  }, [rolePermissions, draftMatrixPermissions, selectedRoleForMatrix]);

  // Handlers for User Actions
  const handleTogglePermission = (module: ModulePermissionKey, action: PermissionAction) => {
    if (selectedRoleForMatrix === 'SUPER_ADMIN') return; // Locked

    setDraftMatrixPermissions((prev) => {
      const currentModulePerms = { ...prev[selectedRoleForMatrix][module] };
      currentModulePerms[action] = !currentModulePerms[action];

      return {
        ...prev,
        [selectedRoleForMatrix]: {
          ...prev[selectedRoleForMatrix],
          [module]: currentModulePerms,
        },
      };
    });
  };

  const handleSaveMatrixPermissions = () => {
    if (selectedRoleForMatrix === 'SUPER_ADMIN') return;

    try {
      dispatch({
        type: 'UPDATE_ROLE_PERMISSIONS',
        payload: {
          role: selectedRoleForMatrix,
          permissions: draftMatrixPermissions[selectedRoleForMatrix],
          actor: currentActor.name,
        },
      });
      showToast(`Permissions for ${ROLE_META[selectedRoleForMatrix].label} updated successfully.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const handleResetMatrixPermissions = () => {
    try {
      dispatch({
        type: 'RESET_ROLE_PERMISSIONS',
        payload: {
          role: selectedRoleForMatrix,
          actor: currentActor.name,
        },
      });
      setDraftMatrixPermissions((prev) => ({
        ...prev,
        [selectedRoleForMatrix]: JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS[selectedRoleForMatrix].permissions)),
      }));
      showToast(`Permissions for ${ROLE_META[selectedRoleForMatrix].label} restored to defaults.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  // Form State for Add User
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    username: '',
    role: 'ADMIN' as PortalRole,
    department: 'Platform Engineering',
    phone: '',
    notes: '',
    mfaEnabled: true,
    isInvited: true,
  });

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      dispatch({
        type: 'ADD_PORTAL_USER',
        payload: {
          user: {
            name: addForm.name,
            email: addForm.email,
            username: addForm.username || addForm.email.split('@')[0],
            role: addForm.role,
            status: addForm.isInvited ? 'INVITED' : 'ACTIVE',
            department: addForm.department,
            phone: addForm.phone,
            notes: addForm.notes,
            mfaEnabled: addForm.mfaEnabled,
          },
          actor: currentActor.name,
        },
      });
      setIsAddUserModalOpen(false);
      setAddForm({
        name: '',
        email: '',
        username: '',
        role: 'ADMIN',
        department: 'Platform Engineering',
        phone: '',
        notes: '',
        mfaEnabled: true,
        isInvited: true,
      });
      showToast('Portal user provisioned successfully.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  // Form State for Edit User
  const [editForm, setEditForm] = useState<{
    name: string;
    email: string;
    role: PortalRole;
    department: string;
    phone: string;
    notes: string;
    mfaEnabled: boolean;
  }>({
    name: '',
    email: '',
    role: 'ADMIN',
    department: '',
    phone: '',
    notes: '',
    mfaEnabled: false,
  });

  const openEditModal = (user: PortalUser) => {
    const guard = canManageUser(currentActor.role, user, users);
    if (!guard.allowed) {
      showToast(guard.reason || 'Protected account: Permission denied.', 'error');
      return;
    }
    setEditingUser(user);
    setEditForm({
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      phone: user.phone || '',
      notes: user.notes || '',
      mfaEnabled: user.mfaEnabled,
    });
  };

  const handleUpdateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      dispatch({
        type: 'UPDATE_PORTAL_USER',
        payload: {
          userId: editingUser.id,
          updates: {
            name: editForm.name,
            email: editForm.email,
            role: editForm.role,
            department: editForm.department,
            phone: editForm.phone,
            notes: editForm.notes,
            mfaEnabled: editForm.mfaEnabled,
          },
          actor: currentActor.name,
        },
      });
      setEditingUser(null);
      showToast(`User '${editForm.name}' updated successfully.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  // Status Change Confirmation
  const [statusReason, setStatusReason] = useState('');
  const openStatusModal = (user: PortalUser, newStatus: UserStatus) => {
    const guard = canManageUser(currentActor.role, user, users);
    if (!guard.allowed && (newStatus === 'DEACTIVATED' || newStatus === 'RESTRICTED')) {
      showToast(guard.reason || 'Protected account: Permission denied.', 'error');
      return;
    }
    setStatusChangeTarget({ user, newStatus });
    setStatusReason('');
  };

  const handleConfirmStatusChange = () => {
    if (!statusChangeTarget) return;
    try {
      dispatch({
        type: 'UPDATE_USER_STATUS',
        payload: {
          userId: statusChangeTarget.user.id,
          status: statusChangeTarget.newStatus,
          reason: statusReason.trim() || 'Status changed by platform administrator',
          actor: currentActor.name,
        },
      });
      showToast(`Account status updated to ${statusChangeTarget.newStatus}.`);
      setStatusChangeTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  // Simulated Invitation & Reset Link
  const handleOpenInvitation = (user: PortalUser) => {
    setInvitationTarget(user);
    setCopiedLink(false);
    try {
      dispatch({
        type: 'REISSUE_USER_INVITATION',
        payload: {
          userId: user.id,
          actor: currentActor.name,
        },
      });
    } catch {
      // ignore
    }
  };

  const simulatedInviteUrl = useMemo(() => {
    if (!invitationTarget) return '';
    return `https://salonsys.pk/auth/activate?token=sim_${invitationTarget.id.replace('usr-', '')}_${Date.now().toString(36)}`;
  }, [invitationTarget]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
      {/* 1. Header & Active Persona Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <span>Portal Users &amp; Role Privileges</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
              Batch 10B
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage iSysware admin accounts, security credentials, and granular permission matrices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Quick Persona Switcher */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <span className="text-slate-400 font-medium text-[11px]">Active Persona:</span>
            <select
              value={currentActor.id}
              onChange={(e) => {
                dispatch({
                  type: 'SWITCH_ACTIVE_DEMO_USER',
                  payload: { userId: e.target.value },
                });
                showToast(`Switched active demo session to ${users.find(u => u.id === e.target.value)?.name}`);
              }}
              className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({ROLE_META[u.role].label})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setIsAddUserModalOpen(true)}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95 shadow-sm transition-all flex items-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add User</span>
          </button>
        </div>
      </div>

      {/* Simulated Authorization Banner */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#9D2558] flex-shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="text-slate-900 font-bold">Simulated Frontend Authorization Mode:</strong> For this comprehensive demonstration portal, permissions and roles operate locally via canonical state. In production deployment, all cryptographic tokens, authorization claims, and row-level security checks are enforced strictly by backend API gateways and database constraints.
        </div>
      </div>

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl text-xs shadow-sm border ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* 2. Top 4 Compact Rose Velvet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Users */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Platform Roster</span>
            <Users className="w-4 h-4 text-[#9D2558]" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 tabular-nums">
              {userCounts.total} Registered Accounts
            </div>
            <div className="text-[11px] text-slate-500">
              {userCounts.active} Active • {userCounts.invited} Invited
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
              100% Provisioned
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              iSysware Team
            </span>
          </div>
        </div>

        {/* Card 2: Governance & Custody */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Governance &amp; Custody</span>
            <ShieldAlert className="w-4 h-4 text-[#9D2558]" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 tabular-nums">
              {userCounts.superAdmins} Super Admin • {userCounts.admins} Admin
            </div>
            <div className="text-[11px] text-slate-500">
              Root Custodian: Protected
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" />
              <span>Anti-Lockout Active</span>
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              Dual Governance
            </span>
          </div>
        </div>

        {/* Card 3: Operational Specialists */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Operations Division</span>
            <Layers className="w-4 h-4 text-[#9D2558]" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 tabular-nums">
              {userCounts.total - userCounts.superAdmins - userCounts.admins} Line Specialists
            </div>
            <div className="text-[11px] text-slate-500">
              Finance, Growth &amp; Support Teams
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-[#9D2558] border border-rose-200">
              Role Segregation
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              4 Disciplines
            </span>
          </div>
        </div>

        {/* Card 4: Security Posture */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between hover:border-[#9D2558]/30 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Security Posture</span>
            <KeyRound className="w-4 h-4 text-[#9D2558]" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 tabular-nums">
              {userCounts.mfaAdoptionPercent}% MFA Adoption
            </div>
            <div className="text-[11px] text-slate-500">
              {userCounts.mfaEnabledCount} of {userCounts.total} Users Protected
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                userCounts.restricted > 0
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              {userCounts.restricted} Restricted
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              2FA Mandated
            </span>
          </div>
        </div>
      </div>

      {/* 3. Section Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 pb-1">
        {[
          { id: 'USER_DIRECTORY', label: 'User Directory & Credentials', icon: Users },
          { id: 'ROLE_PERMISSIONS', label: 'Role Permissions Matrix', icon: ShieldCheck },
          { id: 'GOVERNANCE_RULES', label: 'Super Admin & Security Policies', icon: Lock },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as TabView)}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#9D2558] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 4. Tab Content Area */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
        
        {/* TAB 1: USER DIRECTORY */}
        {activeTab === 'USER_DIRECTORY' && (
          <div className="space-y-6">
            {/* Filters Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Status Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                {[
                  { id: 'ALL', label: `All (${userCounts.total})` },
                  { id: 'ACTIVE', label: `Active (${userCounts.active})` },
                  { id: 'INVITED', label: `Invited (${userCounts.invited})` },
                  { id: 'DEACTIVATED', label: `Deactivated (${userCounts.deactivated})` },
                  { id: 'RESTRICTED', label: `Restricted (${userCounts.restricted})` },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStatusFilter(s.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === s.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Search & Role Select */}
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, email, role..."
                    className="pl-8 pr-3 py-1.5 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] w-48 sm:w-60"
                  />
                </div>

                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as any)}
                  className="px-3 py-1.5 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] bg-white cursor-pointer"
                >
                  <option value="ALL">All Roles</option>
                  <option value="SUPER_ADMIN">Super Administrator</option>
                  <option value="ADMIN">System Administrator</option>
                  <option value="BILLING_FINANCE">Billing &amp; Finance</option>
                  <option value="SALES_ONBOARDING">Sales &amp; Onboarding</option>
                  <option value="SUPPORT_SPECIALIST">Support Specialist</option>
                  <option value="AUDITOR">Compliance Auditor</option>
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">User Identity</th>
                    <th className="py-3 px-3">Role</th>
                    <th className="py-3 px-3">Department</th>
                    <th className="py-3 px-3">Security</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Activity</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No portal users match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => {
                      const roleMeta = ROLE_META[user.role];
                      const isSelf = user.id === currentActor.id;
                      return (
                        <tr key={user.id} className="hover:bg-slate-50/80 transition-colors">
                          {/* User Identity */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#9D2558] to-[#601235] text-white flex items-center justify-center font-bold text-xs shadow-xs flex-shrink-0">
                                {user.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 flex items-center gap-1.5 truncate">
                                  <span>{user.name}</span>
                                  {user.isProtected && (
                                    <span title="Root Super Administrator" className="text-amber-500">
                                      ★
                                    </span>
                                  )}
                                  {isSelf && (
                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-bold">
                                      You
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono truncate">
                                  {user.email}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Role */}
                          <td className="py-3 px-3">
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${roleMeta.badgeClass}`}>
                              {roleMeta.label}
                            </span>
                          </td>

                          {/* Department */}
                          <td className="py-3 px-3 text-slate-600 font-medium">
                            {user.department}
                          </td>

                          {/* Security */}
                          <td className="py-3 px-3">
                            {user.mfaEnabled ? (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                <span>2FA Active</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                                <span>Password Only</span>
                              </span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                                user.status === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : user.status === 'INVITED'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : user.status === 'RESTRICTED'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {user.status}
                            </span>
                          </td>

                          {/* Activity */}
                          <td className="py-3 px-3 text-slate-500 text-[11px] whitespace-nowrap">
                            {user.status === 'INVITED'
                              ? `Invited: ${user.invitedAt ? user.invitedAt.slice(0, 10) : 'Pending'}`
                              : `Last: ${user.lastLoginAt || '—'}`}
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Reissue Invitation / Reset Link */}
                              <button
                                type="button"
                                onClick={() => handleOpenInvitation(user)}
                                title={user.status === 'INVITED' ? 'Reissue Invitation Link' : 'Generate Password Reset Link'}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                {user.status === 'INVITED' ? <Mail className="w-3.5 h-3.5" /> : <Key className="w-3.5 h-3.5" />}
                              </button>

                              {/* Edit User */}
                              <button
                                type="button"
                                onClick={() => openEditModal(user)}
                                title="Edit User Details & Role"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#9D2558] hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {/* Status Action: Deactivate or Activate */}
                              {user.status === 'ACTIVE' ? (
                                <button
                                  type="button"
                                  onClick={() => openStatusModal(user, 'DEACTIVATED')}
                                  title="Deactivate Account"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                >
                                  <UserX className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openStatusModal(user, 'ACTIVE')}
                                  title="Activate Account"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: ROLE PERMISSIONS MATRIX */}
        {activeTab === 'ROLE_PERMISSIONS' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Role Permission Matrix
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure fine-grained module access rights for platform roles.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetMatrixPermissions}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Reset to Defaults</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveMatrixPermissions}
                  disabled={!isMatrixDirty || selectedRoleForMatrix === 'SUPER_ADMIN'}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isMatrixDirty && selectedRoleForMatrix !== 'SUPER_ADMIN'
                      ? 'bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white shadow-sm'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                  }`}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Permissions</span>
                </button>
              </div>
            </div>

            {/* Role Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-100 scrollbar-thin">
              {(Object.keys(ROLE_META) as PortalRole[]).map((r) => {
                const isSelected = selectedRoleForMatrix === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRoleForMatrix(r)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>{ROLE_META[r].label}</span>
                    {r === 'SUPER_ADMIN' && <Lock className="w-3 h-3 text-amber-400" />}
                  </button>
                );
              })}
            </div>

            {/* Selected Role Meta Description */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <span>{ROLE_META[selectedRoleForMatrix].label}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${ROLE_META[selectedRoleForMatrix].badgeClass}`}>
                    {selectedRoleForMatrix}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {ROLE_META[selectedRoleForMatrix].description}
                </div>
              </div>

              {selectedRoleForMatrix === 'SUPER_ADMIN' && (
                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-900 bg-purple-100/80 px-3 py-1.5 rounded-xl border border-purple-200">
                  <Lock className="w-3.5 h-3.5 text-purple-700" />
                  <span>Permanently Unlocked System Role</span>
                </div>
              )}
            </div>

            {/* Permissions Matrix Grid */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Functional Module</th>
                    <th className="py-3 px-3 text-center">View</th>
                    <th className="py-3 px-3 text-center">Create</th>
                    <th className="py-3 px-3 text-center">Edit</th>
                    <th className="py-3 px-3 text-center">Approve</th>
                    <th className="py-3 px-3 text-center">Refund</th>
                    <th className="py-3 px-3 text-center">Export</th>
                    <th className="py-3 px-3 text-center">Settings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(Object.keys(MODULE_META) as ModulePermissionKey[]).map((modKey) => {
                    const modInfo = MODULE_META[modKey];
                    const perms = draftMatrixPermissions[selectedRoleForMatrix]?.[modKey] || {};
                    const isLocked = selectedRoleForMatrix === 'SUPER_ADMIN';

                    return (
                      <tr key={modKey} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{modInfo.label}</div>
                          <div className="text-[10px] text-slate-500">{modInfo.description}</div>
                        </td>

                        {(['view', 'create', 'edit', 'approve', 'refund', 'export', 'settings'] as PermissionAction[]).map((action) => {
                          const isEnabled = Boolean(perms[action]);
                          return (
                            <td key={action} className="py-3 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={isEnabled}
                                disabled={isLocked}
                                onChange={() => handleTogglePermission(modKey, action)}
                                className={`rounded text-[#9D2558] focus:ring-[#9D2558] ${
                                  isLocked ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                                }`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: GOVERNANCE & SECURITY POLICIES */}
        {activeTab === 'GOVERNANCE_RULES' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Super Administrator &amp; Access Governance Safeguards
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Constitutional rules ensuring continuity, anti-lockout protection, and credential confidentiality.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Safeguard 1: Protected Super Admin */}
              <div className="p-5 rounded-2xl bg-purple-50/60 border border-purple-200/80 space-y-2">
                <div className="flex items-center gap-2 text-purple-900 font-bold text-xs uppercase tracking-wider">
                  <ShieldAlert className="w-4 h-4 text-purple-700" />
                  <span>Super Admin Account Protection Invariant</span>
                </div>
                <p className="text-xs text-purple-950/90 leading-relaxed">
                  System administrators, line specialists, and external auditors are strictly prohibited from provisioning, modifying, deactivating, or demoting a Super Administrator. Only an existing Super Administrator may perform governance operations on peer Super Admin accounts.
                </p>
              </div>

              {/* Safeguard 2: Anti-Lockout */}
              <div className="p-5 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-2">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
                  <Lock className="w-4 h-4 text-amber-700" />
                  <span>Accidental Platform Lockout Prevention</span>
                </div>
                <p className="text-xs text-amber-950/90 leading-relaxed">
                  The system enforces an unbreakable constraint: the last active Super Administrator cannot be deactivated, demoted, or deleted. The root Super Administrator account (★) is permanently protected from deletion.
                </p>
              </div>

              {/* Safeguard 3: Credential Privacy */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
                  <KeyRound className="w-4 h-4 text-[#9D2558]" />
                  <span>Zero Plaintext Password Storage</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  User provisioning employs single-use cryptographic invitation tokens. Plaintext passwords are never accepted, stored, or revealed in frontend state or audit logs. Password resets generate ephemeral HTTPS activation coordinates.
                </p>
              </div>

              {/* Safeguard 4: Separation of Duties */}
              <div className="p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Dual Control &amp; Audit Trail</span>
                </div>
                <p className="text-xs text-emerald-950/90 leading-relaxed">
                  Every user provision, role modification, status change, and invitation reissue generates an immutable <code>PlatformAuditEvent</code> with actor attribution, previous-versus-new diffs, and timestamp recording.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 5. Modals */}

      {/* A. Add User Modal */}
      {isAddUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Provision New Portal User</h3>
                  <p className="text-[11px] text-slate-500">Create an administrative account with role privileges</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddUserModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Display Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={addForm.name}
                    onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                    placeholder="e.g. Tariq Mehmood"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    placeholder="tariq@isysware.com"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    value={addForm.username}
                    onChange={(e) => setAddForm({ ...addForm, username: e.target.value })}
                    placeholder="tmehmood (auto from email)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Assigned Role <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={addForm.role}
                    onChange={(e) => setAddForm({ ...addForm, role: e.target.value as PortalRole })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] bg-white cursor-pointer"
                  >
                    {currentActor.role === 'SUPER_ADMIN' && (
                      <option value="SUPER_ADMIN">Super Administrator</option>
                    )}
                    <option value="ADMIN">System Administrator</option>
                    <option value="BILLING_FINANCE">Billing &amp; Finance</option>
                    <option value="SALES_ONBOARDING">Sales &amp; Onboarding</option>
                    <option value="SUPPORT_SPECIALIST">Support Specialist</option>
                    <option value="AUDITOR">Compliance Auditor</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={addForm.department}
                    onChange={(e) => setAddForm({ ...addForm, department: e.target.value })}
                    placeholder="e.g. Platform Engineering"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={addForm.phone}
                    onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                    placeholder="+92 300 1234567"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={addForm.mfaEnabled}
                    onChange={(e) => setAddForm({ ...addForm, mfaEnabled: e.target.checked })}
                    className="rounded text-[#9D2558] focus:ring-[#9D2558]"
                  />
                  <span>Enforce Two-Factor Authentication (2FA)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={addForm.isInvited}
                    onChange={(e) => setAddForm({ ...addForm, isInvited: e.target.checked })}
                    className="rounded text-[#9D2558] focus:ring-[#9D2558]"
                  />
                  <span>Send Onboarding Activation Email</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddUserModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95 shadow-sm transition-all cursor-pointer"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* B. Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Edit User: {editingUser.name}</h3>
                  <p className="text-[11px] text-slate-500">Update account coordinates and role allocation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Role Privileges
                  </label>
                  <select
                    value={editForm.role}
                    disabled={editingUser.isProtected}
                    onChange={(e) => setEditForm({ ...editForm, role: e.target.value as PortalRole })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] bg-white cursor-pointer disabled:bg-slate-100"
                  >
                    {currentActor.role === 'SUPER_ADMIN' && (
                      <option value="SUPER_ADMIN">Super Administrator</option>
                    )}
                    <option value="ADMIN">System Administrator</option>
                    <option value="BILLING_FINANCE">Billing &amp; Finance</option>
                    <option value="SALES_ONBOARDING">Sales &amp; Onboarding</option>
                    <option value="SUPPORT_SPECIALIST">Support Specialist</option>
                    <option value="AUDITOR">Compliance Auditor</option>
                  </select>
                  {editingUser.isProtected && (
                    <p className="text-[10px] text-amber-600 mt-1">Protected account role cannot be changed.</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                  />
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={editForm.mfaEnabled}
                    onChange={(e) => setEditForm({ ...editForm, mfaEnabled: e.target.checked })}
                    className="rounded text-[#9D2558] focus:ring-[#9D2558]"
                  />
                  <span>Enforce Two-Factor Authentication (2FA)</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95 shadow-sm transition-all cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* C. Status Change Confirmation Modal */}
      {statusChangeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  statusChangeTarget.newStatus === 'DEACTIVATED'
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {statusChangeTarget.newStatus === 'DEACTIVATED' ? 'Deactivate Portal Account?' : 'Activate Portal Account?'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Target: {statusChangeTarget.user.name} ({statusChangeTarget.user.email})
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {statusChangeTarget.newStatus === 'DEACTIVATED'
                ? 'Deactivating this user will revoke all active login sessions and prevent access to platform tools. Audit records will be preserved.'
                : 'Reactivating this user will restore platform access based on their assigned role permissions.'}
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Operational Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                required
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Reason for audit log records..."
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStatusChangeTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmStatusChange}
                disabled={!statusReason.trim()}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-colors cursor-pointer ${
                  statusChangeTarget.newStatus === 'DEACTIVATED'
                    ? 'bg-rose-600 hover:bg-rose-700 disabled:opacity-50'
                    : 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50'
                }`}
              >
                Confirm {statusChangeTarget.newStatus}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* D. Invitation & Password Reset Modal */}
      {invitationTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {invitationTarget.status === 'INVITED' ? 'Account Activation Link' : 'Password Reset Link'}
                  </h3>
                  <p className="text-[11px] text-slate-500">Target: {invitationTarget.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInvitationTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Simulated Ephemeral Token URL:
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200 font-mono text-[11px] text-[#9D2558] break-all select-all">
                {simulatedInviteUrl}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-slate-400">Expires in 24 hours • Single use</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(simulatedInviteUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2500);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div>
                <strong>Simulated Dispatch:</strong> Activation dispatch simulated to <code>{invitationTarget.email}</code>. In live production, single-use HTTPS activation tokens are emailed securely via transactional delivery.
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setInvitationTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
