import { describe, expect, it } from 'vitest';
import { resolveEffectivePageKeys } from '../domain/constants/legacyPageExpansion';
import { selectTenantContractedPlanVersion } from '../domain/selectors';

const registry = [
  { key: 'essential', label: 'Essential', department: 'Core', universal: true },
  { key: 'page.pos.billing', label: 'POS', department: 'Operations' },
  { key: 'page.services.catalogue', label: 'Services', department: 'Operations' },
  { key: 'page.custom', label: 'Custom', department: 'Operations' },
] as any;

describe('tenant entitlement display resolution', () => {
  it('resolves PAGE_LEVEL using exact canonical keys plus registry universals', () => {
    expect(resolveEffectivePageKeys('PAGE_LEVEL', ['page.pos.billing', 'unknown'], [], registry)).toEqual(['essential', 'page.pos.billing']);
  });

  it('expands LEGACY_MODULES through the compatibility adapter and includes essentials', () => {
    expect(resolveEffectivePageKeys('LEGACY_MODULES', undefined, ['pos', 'services'] as any, registry)).toEqual([
      'essential', 'page.pos.billing', 'page.services.catalogue',
    ]);
  });

  it('keeps active and locked counts consistent with the canonical registry', () => {
    const keys = resolveEffectivePageKeys('PAGE_LEVEL', ['page.pos.billing'], [], registry);
    expect(registry.filter((entry: any) => keys.includes(entry.key)).length).toBe(2);
    expect(registry.length - registry.filter((entry: any) => keys.includes(entry.key)).length).toBe(2);
  });

  it('uses the tenant contract version id and does not fall back to latest catalogue data', () => {
    const versionA = { id: 'published-a', allowedModules: ['pos'], isActive: true };
    const versionB = { id: 'published-b', allowedModules: ['services'], isActive: true };
    const state = { tenants: [{ id: 'tenant-1', contractPlanCode: 'STANDARD', contractPlanVersionId: 'published-a' }], plans: [{ code: 'STANDARD', versions: [versionA, versionB] }] } as any;
    expect(selectTenantContractedPlanVersion(state, 'tenant-1')?.id).toBe('published-a');
    state.tenants[0].contractPlanVersionId = 'published-b';
    expect(selectTenantContractedPlanVersion(state, 'tenant-1')?.id).toBe('published-b');
  });
});
