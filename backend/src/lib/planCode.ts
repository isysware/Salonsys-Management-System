export type PlanCode = string;

export const PLAN_CODE_PATTERN = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

export function normalizePlanCode(value: string): string {
  return value.trim().toUpperCase().replace(/-/g, '_');
}

export function isValidPlanCode(value: string): boolean {
  return value.length >= 2 && value.length <= 40 && PLAN_CODE_PATTERN.test(value);
}
