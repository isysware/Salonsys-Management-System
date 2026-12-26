export type PlanCode = string;

export const PLAN_CODE_PATTERN = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

export function normalizePlanCode(value: string): string {
  return value.trim().toUpperCase().replace(/-/g, '_');
}

/** Derives a stable, readable code from user-facing plan name text. */
export function derivePlanCode(name: string): string {
  const normalized = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  const safe = normalized || 'PLAN';
  const prefixed = /^[A-Z]/.test(safe) ? safe : `PLAN_${safe}`;
  return prefixed.slice(0, 40).replace(/_+$/g, '') || 'PLAN';
}

export function isValidPlanCode(value: string): boolean {
  return value.length >= 2 && value.length <= 40 && PLAN_CODE_PATTERN.test(value);
}
