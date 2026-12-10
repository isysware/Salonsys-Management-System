import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, RotateCcw, Save, ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { rbacApi, PortalPageDefinition, PortalUserRecord } from '../../api/rbac';
import { ApiError } from '../../api/client';

interface UserPrivilegesDrawerProps {
  user: PortalUserRecord | null;
  onClose: () => void;
  onSaved?: () => void;
}

export const UserPrivilegesDrawer: React.FC<UserPrivilegesDrawerProps> = ({
  user,
  onClose,
  onSaved,
}) => {
  const [pages, setPages] = useState<PortalPageDefinition[]>([]);
  const [matrix, setMatrix] = useState<Record<string, Record<string, boolean>>>({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSuccess(null);

    Promise.all([rbacApi.getRegistry(), rbacApi.getUserPrivileges(user.id)])
      .then(([reg, privs]) => {
        if (cancelled) return;
        setPages(reg.pages || []);
        setMatrix(privs.effective || {});
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Failed to load user privileges.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = pages.filter(
      (p) =>
        !q ||
        p.pageLabel.toLowerCase().includes(q) ||
        p.moduleLabel.toLowerCase().includes(q) ||
        p.routePath.toLowerCase().includes(q),
    );
    const map = new Map<string, { label: string; items: PortalPageDefinition[] }>();
    for (const p of filtered) {
      const existing = map.get(p.moduleCode);
      if (existing) {
        existing.items.push(p);
      } else {
        map.set(p.moduleCode, { label: p.moduleLabel, items: [p] });
      }
    }
    return Array.from(map.entries());
  }, [pages, search]);

  if (!user) return null;

  const isProtected = user.roleCode === 'SUPER_ADMIN';

  const toggleAction = (pageKey: string, action: string) => {
    if (isProtected) return;
    setMatrix((prev) => ({
      ...prev,
      [pageKey]: {
        ...(prev[pageKey] || {}),
        [action]: !(prev[pageKey]?.[action] ?? false),
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload: Array<{ pageKey: string; action: string; allowed: boolean }> = [];
      for (const page of pages) {
        for (const action of page.supportedActions) {
          payload.push({
            pageKey: page.pageKey,
            action,
            allowed: Boolean(matrix[page.pageKey]?.[action]),
          });
        }
      }
      await rbacApi.updateUserPrivileges(user.id, payload);
      setSuccess('User privileges updated.');
      onSaved?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save user privileges.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await rbacApi.resetUserPrivileges(user.id);
      setMatrix(res.effective || {});
      setSuccess('Privileges reset to role defaults.');
      onSaved?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to reset privileges.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-xs" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-linear-to-r from-[#9D2558] to-[#750D35] text-white">
          <div>
            <h3 className="text-base font-bold">{user.fullName} — Page Privileges</h3>
            <p className="text-xs text-white/80">
              {user.email} • Role: {user.roleCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-2 bg-slate-50/60">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pages or modules..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
            />
          </div>
          {!isProtected && (
            <>
              <button
                type="button"
                disabled={saving || loading}
                onClick={handleReset}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Role
              </button>
              <button
                type="button"
                disabled={saving || loading}
                onClick={handleSave}
                className="px-3.5 py-1.5 rounded-xl bg-[#9D2558] hover:bg-[#750D35] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Privileges'}
              </button>
            </>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {isProtected && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Protected Super Admin account has full access and cannot be restricted.</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading page registry...</div>
          ) : (
            grouped.map(([moduleCode, group]) => (
              <div key={moduleCode} className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                  {group.label}
                </div>
                <div className="divide-y divide-slate-100">
                  {group.items.map((page) => (
                    <div key={page.pageKey} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{page.pageLabel}</div>
                        <div className="text-[11px] text-slate-400">{page.routePath}</div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {page.supportedActions.map((action) => {
                          const checked = isProtected || Boolean(matrix[page.pageKey]?.[action]);
                          return (
                            <label
                              key={action}
                              className={`px-2 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 select-none ${
                                checked
                                  ? 'bg-[#9D2558]/10 border-[#9D2558]/30 text-[#9D2558]'
                                  : 'bg-white border-slate-200 text-slate-500'
                              } ${isProtected ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={isProtected}
                                onChange={() => toggleAction(page.pageKey, action)}
                                className="accent-[#9D2558]"
                              />
                              <span>{action}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
