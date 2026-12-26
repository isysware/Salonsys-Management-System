import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, Lock, Check } from 'lucide-react';
import type { PageEntitlementRegistryEntry } from '../../../api/domain';

interface Props { entries: PageEntitlementRegistryEntry[]; selectedKeys: string[]; onChange: (keys: string[]) => void; disabled?: boolean; }

export const PageEntitlementSelector: React.FC<Props> = ({ entries, selectedKeys, onChange, disabled }) => {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState('');
  const selected = new Set(selectedKeys);
  const available = entries.filter(e => e.selectable !== false && e.universal !== true && e.implemented !== false);
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, PageEntitlementRegistryEntry[]>();
    entries.filter(e => !q || `${e.label} ${e.key} ${e.description || ''}`.toLowerCase().includes(q)).forEach(e => {
      const group = e.kind === 'report' || (e.department || '').toLowerCase().includes('report') ? 'Reports & Analytics' : (e.department || 'Other');
      map.set(group, [...(map.get(group) || []), e]);
    });
    return [...map.entries()];
  }, [entries, query]);
  const toggle = (entry: PageEntitlementRegistryEntry) => {
    if (disabled || entry.selectable === false || entry.universal || entry.implemented === false) return;
    const next = new Set(selected);
    if (next.has(entry.key)) {
      next.delete(entry.key);
      const dependents = entries.filter(e => (e.dependencies || []).includes(entry.key) && next.has(e.key));
      dependents.forEach(e => next.delete(e.key));
      if (dependents.length) setNotice(`${dependents.length} dependent selection(s) were removed.`);
    } else {
      const missing = (entry.dependencies || []).filter(d => !next.has(d));
      missing.forEach(d => next.add(d));
      if (missing.length) setNotice(`Required dependencies were selected: ${missing.join(', ')}`);
      next.add(entry.key);
    }
    onChange([...next]);
  };
  const toggleGroup = (groupEntries: PageEntitlementRegistryEntry[], enable: boolean) => {
    const next = new Set(selected);
    groupEntries.filter(e => e.selectable !== false && !e.universal && e.implemented !== false).forEach(e => {
      if (enable) { (e.dependencies || []).forEach(d => next.add(d)); next.add(e.key); } else next.delete(e.key);
    });
    onChange([...next]);
  };
  return <section className="rounded-xl border border-slate-200 bg-white/70 p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-bold text-slate-800">Page &amp; Feature Entitlements</h3><p className="text-[11px] text-slate-500">Registry-driven selector · {selectedKeys.length} selected / {available.length} available</p></div><div className="relative"><Search className="absolute left-2 top-2 w-3.5 h-3.5 text-slate-400"/><input aria-label="Search entitlements" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search pages or reports" className="w-48 pl-7 pr-2 py-1.5 text-xs rounded-md border border-slate-200"/></div></div>
    {notice && <div className="text-[11px] rounded-md bg-amber-50 text-amber-800 px-2 py-1">{notice}</div>}
    <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">{groups.map(([group, groupEntries]) => { const selectable = groupEntries.filter(e => e.selectable !== false && !e.universal && e.implemented !== false); const all = selectable.length > 0 && selectable.every(e => selected.has(e.key)); return <div key={group} className="rounded-lg border border-slate-200 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-slate-50"><button type="button" onClick={() => setCollapsed(c => ({...c, [group]: !c[group]}))} className="flex items-center gap-1 text-xs font-semibold text-slate-700">{collapsed[group] ? <ChevronRight className="w-3.5 h-3.5"/> : <ChevronDown className="w-3.5 h-3.5"/>}{group} <span className="text-slate-400">({selectable.length})</span></button>{selectable.length > 0 && <button type="button" disabled={disabled} onClick={() => toggleGroup(selectable, !all)} className="text-[11px] text-[#9D2558] disabled:opacity-40">{all ? 'Deselect all' : 'Select all'}</button>}</div>
      {!collapsed[group] && <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 p-2">{groupEntries.map(e => { const locked = e.selectable === false || e.universal || e.implemented === false; return <label key={e.key} className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-xs ${locked ? 'bg-slate-50 text-slate-400' : 'hover:bg-rose-50 text-slate-700'}`}><input type="checkbox" id={`page-entitlement-${e.key}`} checked={selected.has(e.key)} disabled={disabled || locked} onChange={() => toggle(e)} className="mt-0.5 accent-[#9D2558]"/><span className="min-w-0"><span className="block font-medium">{e.label} {e.universal && <span className="text-[10px] text-emerald-600">Always available</span>}{locked && !e.universal && <Lock className="inline w-3 h-3 ml-1"/>}</span><span className="block text-[10px] text-slate-400 truncate">{e.description || e.key}{e.dependencies?.length ? ` · requires ${e.dependencies.join(', ')}` : ''}</span></span>{selected.has(e.key) && <Check className="w-3 h-3 text-emerald-600 ml-auto mt-1"/>}</label>;})}</div>}
    </div>;})}</div>
  </section>;
};
