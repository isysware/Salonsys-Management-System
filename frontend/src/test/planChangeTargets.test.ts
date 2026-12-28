import { describe, expect, it } from 'vitest';
import { getPublishedTargetVersion } from '../domain/calculations/planChangeTargets';

const base = { id: 'p', code: 'QA_SYNTHETIC_PLAN' as any, name: 'QA', description: '', isArchived: false } as any;

describe('change-plan target eligibility', () => {
  it('selects a published active version from versions when currentVersion is a draft', () => {
    const plan = { ...base, currentVersion: { id: 'draft', versionNumber: 2, isActive: false, isPublished: false }, versions: [{ id: 'v1', versionNumber: 1, isActive: true, isPublished: true }] };
    expect(getPublishedTargetVersion(plan)).toMatchObject({ id: 'v1' });
  });

  it('does not expose draft or inactive versions', () => {
    const plan = { ...base, currentVersion: { id: 'draft', versionNumber: 2, isActive: true, isPublished: false }, versions: [{ id: 'inactive', versionNumber: 1, isActive: false, isPublished: true }] };
    expect(getPublishedTargetVersion(plan)).toBeUndefined();
  });

  it('excludes the current effective plan version', () => {
    const plan = { ...base, currentVersion: { id: 'v1', versionNumber: 1, isActive: true, isPublished: true }, versions: [] };
    expect(getPublishedTargetVersion(plan, 'QA_SYNTHETIC_PLAN', 'v1')).toBeUndefined();
  });
});
