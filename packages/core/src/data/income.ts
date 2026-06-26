// ============================================================
// Income track (Progress Track, 100 spaces)
// ============================================================

export const INITIAL_MONEY = 17;
export const INITIAL_INCOME_SPACE = 10;
export const LOAN_AMOUNT = 30;
export const LOAN_INCOME_LEVEL_PENALTY = 3;
export const MAX_INCOME_LEVEL = 30;
export const MIN_INCOME_LEVEL = -10;
export const MAX_INCOME_SPACE = 99;

/**
 * Income LEVEL of a track space:
 *   spaces  0-10  -> levels -10..0   (1 space per level)
 *   spaces 11-30  -> levels   1..10  (2 spaces per level)
 *   spaces 31-60  -> levels  11..20  (3 spaces per level)
 *   spaces 61-96  -> levels  21..29  (4 spaces per level)
 *   spaces 97-99  -> level  30
 */
export function incomeLevelFromSpace(space: number): number {
  const s = Math.max(0, Math.min(99, Math.round(space)));
  if (s <= 10) return s - 10;
  if (s <= 30) return Math.ceil((s - 10) / 2);
  if (s <= 60) return 10 + Math.ceil((s - 30) / 3);
  if (s <= 96) return 20 + Math.ceil((s - 60) / 4);
  return 30;
}

/** Highest-numbered space within a level (used when loans drop the marker). */
export function incomeHighestSpaceOfLevel(level: number): number {
  const l = Math.max(MIN_INCOME_LEVEL, Math.min(MAX_INCOME_LEVEL, Math.round(level)));
  if (l <= 0) return l + 10;
  if (l <= 10) return 10 + 2 * l;
  if (l <= 20) return 30 + 3 * (l - 10);
  if (l <= 29) return 60 + 4 * (l - 20);
  return 99;
}

/** Move the marker up `spaces` (never above max). */
export function advanceIncomeSpaces(space: number, spaces: number): number {
  return Math.min(MAX_INCOME_SPACE, space + spaces);
}

/** Take a loan: -3 income levels; returns the new space. */
export function loanNewSpace(space: number): number | null {
  const cur = incomeLevelFromSpace(space);
  const target = cur - LOAN_INCOME_LEVEL_PENALTY;
  if (target < MIN_INCOME_LEVEL) return null;
  return incomeHighestSpaceOfLevel(target);
}
