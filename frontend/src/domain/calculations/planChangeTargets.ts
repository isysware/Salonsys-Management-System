import type { Plan, PlanVersion } from '../types';

type PlanWithVersions = Plan & { currentVersion?: PlanVersion | null; versions?: PlanVersion[] };

export function getPublishedTargetVersion(plan: PlanWithVersions, currentPlanCode?: string, currentPlanVersionId?: string): PlanVersion | undefined {
  return [plan.currentVersion, ...(plan.versions || [])]
    .filter((version): version is PlanVersion => Boolean(version))
    .filter((version) => version.isActive && version.isPublished === true)
    .filter((version) => !(plan.code === currentPlanCode && version.id === currentPlanVersionId))
    .sort((a, b) => b.versionNumber - a.versionNumber)[0];
}
