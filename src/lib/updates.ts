import type { FinanceData } from './types';

/**
 * One-time changes to the saved data, applied when the app reads it.
 * Each one is marked in `cleared` when done, so it runs only once.
 */
export function applyUpdates(data: FinanceData): FinanceData {
  // Dayane's version starts empty: the old one-time clean-ups (below) don't run here.
  return data;
}

const CLEARED = 'expenses-2026-12-21';

/**
 * 21/dez/2026: you asked to erase every expense and installment, to bring them back with "Importar fatura".
 * Cards, incomes and fixed costs stay. Only once: what you add after it stays.
 */
export function clearExpenses(data: FinanceData): FinanceData {
  if (data.cleared?.includes(CLEARED)) return data;
  const paid = Object.fromEntries(Object.entries(data.paid ?? {}).filter(([key]) => !key.startsWith('plan:')));
  return { ...data, plans: [], paid, cleared: [...(data.cleared ?? []), CLEARED] };
}

const CLEARED_ALL = 'everything-2026-12-21';

/**
 * 21/dez/2026, later: you asked to erase ALL the data, to start again with "Importar".
 * Cards, incomes, fixed costs, expenses and paid marks go; your name and settings stay. Only once.
 */
export function clearEverything(data: FinanceData): FinanceData {
  if (data.cleared?.includes(CLEARED_ALL)) return data;
  return {
    ...data, cards: [], incomes: [], fixed: [], plans: [], paid: {},
    cleared: [...(data.cleared ?? []), CLEARED_ALL],
  };
}
