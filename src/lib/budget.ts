import { categoryInfo, fixedCategory, fixedItemCategory, planCategory, type SpendCategory } from './categories';
import { formatMoney } from './money';
import { addMonths, currentMonth, monthOf, type Month } from './month';
import type { Card, FinanceData, FixedActual, FixedExpense, Income, Payment, Plan } from './types';

/**
 * All the money math of the app. Nothing here touches the screen or the phone,
 * so it can be tested on the computer (see src/lib/__tests__).
 */

/** Which value of a cost that varies to use: lowest, middle or highest. */
export type Estimate = 'min' | 'mid' | 'max';

function isActive(item: { from: Month; until?: Month }, month: Month): boolean {
  return item.from <= month && (item.until === undefined || month <= item.until);
}

// ---------- Incomes ----------

/** Incomes that come in that month. */
export function incomesIn(data: FinanceData, month: Month): Income[] {
  return data.incomes.filter((income) => (income.monthly ? isActive(income, month) : income.from === month));
}

export function incomeTotal(data: FinanceData, month: Month): number {
  return incomesIn(data, month).reduce((sum, income) => sum + income.cents, 0);
}

// ---------- Fixed costs ----------

/** The value of a fixed cost. Costs that vary use their middle value unless told otherwise. */
export function fixedValue(item: FixedExpense, estimate: Estimate = 'mid'): number {
  if (!item.varies) return item.cents;
  if (estimate === 'min') return item.minCents;
  if (estimate === 'max') return item.maxCents;
  return Math.round((item.minCents + item.maxCents) / 2);
}

export function fixedIn(data: FinanceData, month: Month): FixedExpense[] {
  return data.fixed.filter((item) => isActive(item, month));
}

export function fixedTotal(data: FinanceData, month: Month, estimate: Estimate = 'mid', today: Month = currentMonth()): number {
  return fixedIn(data, month).reduce((sum, item) => sum + fixedMonthValue(data, item, month, estimate, today), 0);
}

// ---------- Fixed costs filled by purchases ("Comida", "Transporte") ----------

/** Whether your purchases of this cost's category fill it. Costs that vary do, unless you turned it off. */
export function collectsPurchases(item: FixedExpense): boolean {
  return item.collects ?? item.varies;
}

/** The limit you set: the highest value of the range, or the set value. */
export function fixedLimit(item: FixedExpense): number {
  return item.varies ? item.maxCents : item.cents;
}

/**
 * The fixed cost an expense is part of: the one it names, or the one that collects its category.
 * With a month: only when that fixed cost exists in that month. When it ended (Food until dez/26),
 * the payments after it count on their own again, instead of disappearing.
 */
export function envelopeFor(data: FinanceData, plan: Plan, month?: Month): FixedExpense | undefined {
  let found: FixedExpense | undefined;
  if (plan.insideFixed) found = data.fixed.find((item) => item.id === plan.insideFixed);
  if (!found && plan.category) found = data.fixed.find((item) => collectsPurchases(item) && fixedCategory(item.icon) === plan.category);
  if (found && month && !isActive(found, month)) return undefined;
  return found;
}

/** What you spent on a fixed cost in a month, adding the purchases that are part of it. */
export function collectedIn(data: FinanceData, item: FixedExpense, month: Month): number {
  let total = 0;
  for (const plan of data.plans) {
    if (envelopeFor(data, plan, month)?.id !== item.id) continue;
    for (const payment of plan.payments) if (payment.month === month) total += payment.cents;
  }
  return total;
}

/** The average of what you spent in the last months (up to 3) before that month. Months with nothing don't count. */
export function recentAverage(data: FinanceData, item: FixedExpense, before: Month, count = 3): number | undefined {
  const values = Array.from({ length: count }, (_, index) => collectedIn(data, item, addMonths(before, -(index + 1))))
    .filter((value) => value > 0);
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : undefined;
}

/** The forecast of a cost that collects purchases: the average of the last months, or the middle of the range. */
export function fixedForecast(data: FinanceData, item: FixedExpense, month: Month, today: Month = currentMonth()): number {
  if (!collectsPurchases(item)) return fixedValue(item, 'mid');
  return recentAverage(data, item, month < today ? month : today) ?? fixedValue(item, 'mid');
}

/**
 * What a fixed cost takes in a month.
 * - A cost that doesn't collect purchases: its value (the middle, lowest or highest of the range).
 * - A cost that collects purchases:
 *   past months: what you really spent (or the forecast, if you added nothing);
 *   this month: the forecast, or what you spent if it is more already;
 *   next months: the forecast (in the worst case, the highest of the range).
 */
export function fixedMonthValue(data: FinanceData, item: FixedExpense, month: Month, estimate: Estimate = 'mid', today: Month = currentMonth()): number {
  if (!collectsPurchases(item)) return item.actual?.[month]?.cents ?? fixedValue(item, estimate);
  const spent = collectedIn(data, item, month);
  const forecast = estimate === 'mid' ? fixedForecast(data, item, month, today) : fixedValue(item, estimate);
  if (month < today) return spent > 0 ? spent : forecast;
  if (month === today) return Math.max(spent, forecast);
  return forecast;
}

export interface FixedAlert {
  item: FixedExpense;
  /** over = you already spent more than the limit; pace = at this pace the month ends above it. */
  kind: 'over' | 'pace';
  spent: number;
  limit: number;
  /** Where the month ends at the current pace. */
  pace: number;
}

/**
 * Warnings for this month's costs that collect purchases: already above the limit you set,
 * or (from day 5 on) on the way to end above it.
 */
export function fixedAlerts(data: FinanceData, date: Date = new Date()): FixedAlert[] {
  const month = monthOf(date);
  const day = date.getDate();
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const alerts: FixedAlert[] = [];
  for (const item of fixedIn(data, month)) {
    if (!collectsPurchases(item)) continue;
    const spent = collectedIn(data, item, month);
    const limit = fixedLimit(item);
    if (spent <= 0 || limit <= 0) continue;
    const pace = Math.round((spent / day) * daysInMonth);
    if (spent > limit) alerts.push({ item, kind: 'over', spent, limit, pace });
    else if (day >= 5 && pace > limit) alerts.push({ item, kind: 'pace', spent, limit, pace });
  }
  return alerts;
}

// ---------- Installments ----------

/** A plan's payments, from the first month to the last. */
export function sortedPayments(plan: Plan): Payment[] {
  return [...plan.payments].sort((a, b) => a.month.localeCompare(b.month));
}

export interface PaymentInMonth {
  plan: Plan;
  cents: number;
  /** Which payment this is (1 = the first one). */
  number: number;
  /** How many payments the plan has. */
  count: number;
}

/** The payments that count in the totals: all but the ones inside a fixed cost of that month. */
function countedPayments(data: FinanceData): { plan: Plan; payment: Payment }[] {
  return data.plans.flatMap((plan) => plan.payments
    .filter((payment) => !envelopeFor(data, plan, payment.month))
    .map((payment) => ({ plan, payment })));
}

/** What each plan charges in that month. Without a list: the plans that count (not inside a fixed cost of that month). */
export function paymentsIn(data: FinanceData, month: Month, plans?: Plan[]): PaymentInMonth[] {
  const list: PaymentInMonth[] = [];
  for (const plan of plans ?? data.plans.filter((each) => !envelopeFor(data, each, month))) {
    const payments = sortedPayments(plan);
    payments.forEach((payment, index) => {
      if (payment.month === month) list.push({ plan, cents: payment.cents, number: index + 1, count: payments.length });
    });
  }
  return list;
}

export function plansTotal(data: FinanceData, month: Month): number {
  return paymentsIn(data, month).reduce((sum, item) => sum + item.cents, 0);
}

export function cardTotalIn(data: FinanceData, cardId: string, month: Month): number {
  return paymentsIn(data, month)
    .filter((item) => item.plan.cardId === cardId)
    .reduce((sum, item) => sum + item.cents, 0);
}

export interface CardSummary {
  card: Card;
  /** Paid on this card in the month you are looking at. */
  thisMonth: number;
  /** Everything from that month on. */
  remaining: number;
  /** How many months still have something to pay. */
  monthsLeft: number;
  /** Last month with something to pay (undefined when nothing is left). */
  lastMonth?: Month;
}

export function cardSummary(data: FinanceData, card: Card, from: Month): CardSummary {
  const future = countedPayments(data)
    .filter(({ plan, payment }) => plan.cardId === card.id && payment.month >= from)
    .map(({ payment }) => payment);
  const months = new Set(future.map((payment) => payment.month));
  const sorted = [...months].sort();
  return {
    card,
    thisMonth: cardTotalIn(data, card.id, from),
    remaining: future.reduce((sum, payment) => sum + payment.cents, 0),
    monthsLeft: months.size,
    lastMonth: sorted[sorted.length - 1],
  };
}

/** Everything still to pay, on all cards, from that month on. */
export function totalRemaining(data: FinanceData, from: Month): number {
  return countedPayments(data)
    .filter(({ payment }) => payment.month >= from)
    .reduce((sum, { payment }) => sum + payment.cents, 0);
}

/** The last month with an installment, or undefined when there is none. */
export function lastPlanMonth(data: FinanceData): Month | undefined {
  const months = countedPayments(data).map(({ payment }) => payment.month).sort();
  return months[months.length - 1];
}

/** What is left of one plan, from that month on. */
export function planRemaining(plan: Plan, from: Month): { cents: number; count: number; last?: Month } {
  const future = sortedPayments(plan).filter((payment) => payment.month >= from);
  return {
    cents: future.reduce((sum, payment) => sum + payment.cents, 0),
    count: future.length,
    last: future[future.length - 1]?.month,
  };
}

// ---------- Month summary ----------

export interface MonthSummary {
  income: number;
  fixed: number;
  plans: number;
  /** What is left at the end of the month (negative = missing money). */
  balance: number;
  /** Balance when every cost that varies is at its highest. */
  balanceLow: number;
  /** Balance when every cost that varies is at its lowest. */
  balanceHigh: number;
  /** True when some cost varies, so the balance is a range. */
  hasRange: boolean;
}

export function monthSummary(data: FinanceData, month: Month, worstCase = false, today: Month = currentMonth()): MonthSummary {
  const income = incomeTotal(data, month);
  const plans = plansTotal(data, month);
  const fixed = fixedTotal(data, month, worstCase ? 'max' : 'mid', today);
  return {
    income,
    fixed,
    plans,
    balance: income - fixed - plans,
    balanceLow: income - fixedTotal(data, month, 'max', today) - plans,
    balanceHigh: income - fixedTotal(data, month, 'min', today) - plans,
    hasRange: fixedIn(data, month).some((item) => item.varies && item.minCents !== item.maxCents),
  };
}

export interface ProjectionRow {
  month: Month;
  plans: number;
  balance: number;
}

/**
 * Month by month, from "from" until the last installment.
 * Always shows at least `minimum` months.
 */
export function projection(data: FinanceData, from: Month, worstCase = false, minimum = 6): ProjectionRow[] {
  // Until the last installment, and one month past the end of a fixed cost or an income that stops
  // (like an agreement until oct/27), so you see the month things change. Never more than 3 years.
  const ends = [
    lastPlanMonth(data),
    ...[...data.fixed, ...data.incomes].filter((item) => item.until && item.until >= from).map((item) => addMonths(item.until!, 1)),
  ].filter((month): month is Month => !!month);
  const shortest = addMonths(from, minimum - 1);
  const longest = addMonths(from, 35);
  const latest = ends.reduce((max, month) => (month > max ? month : max), shortest);
  const until = latest > longest ? longest : latest;
  const rows: ProjectionRow[] = [];
  for (let month = from; month <= until; month = addMonths(month, 1)) {
    const summary = monthSummary(data, month, worstCase);
    rows.push({ month, plans: summary.plans, balance: summary.balance });
  }
  return rows;
}

/**
 * The note on top of Projeção about when money is left again:
 * - this month is negative → the first month that ends with money left ("first");
 * - this month has money left, but some month after it doesn't → the first month after those
 *   that has money left again ("again"), or, when none does, the first month that misses money ("never").
 * Nothing when every month has money left.
 */
export function moneyLeftNote(rows: ProjectionRow[]):
  | { kind: 'first' | 'again'; row: ProjectionRow }
  | { kind: 'never'; row: ProjectionRow; last: ProjectionRow }
  | undefined {
  if (rows.length === 0) return undefined;
  if (rows[0].balance <= 0) {
    const row = rows.find((each) => each.balance > 0);
    return row ? { kind: 'first', row } : { kind: 'never', row: rows[0], last: rows[rows.length - 1] };
  }
  const missing = rows.findIndex((each) => each.balance <= 0);
  if (missing < 0) return undefined;
  const again = rows.slice(missing).find((each) => each.balance > 0);
  return again ? { kind: 'again', row: again } : { kind: 'never', row: rows[missing], last: rows[rows.length - 1] };
}

/**
 * When the month is negative: the first month after it that ends positive.
 * Returns undefined when the month is already positive or nothing turns positive.
 */
export function firstPositiveMonth(data: FinanceData, from: Month, worstCase = false): ProjectionRow | undefined {
  const rows = projection(data, from, worstCase);
  if (rows.length === 0 || rows[0].balance > 0) return undefined;
  return rows.find((row) => row.balance > 0);
}

// ---------- What already happened in a month, and what is still to come ----------

export interface MonthSoFar {
  income: number;
  /** What already left: purchases already made and fixed costs already charged (or marked as paid). */
  spent: number;
  /** What is still going to leave until the month ends. */
  pending: number;
  /** What is left at the end of the month: income - spent - pending. */
  balance: number;
  /** What already happened, biggest first (a cost your purchases fill: what you spent in it so far). */
  done: SpendItem[];
  /** What is still to come, biggest first (a cost your purchases fill: what is missing to reach its average). */
  later: SpendItem[];
}

/**
 * Splits a month in what already happened and what is still to come.
 * Past months: everything happened. Next months: everything is still to come.
 * This month:
 * - a purchase or installment happened when it was bought on or before today;
 * - a fixed cost happened when the bank charged it (a notification or a statement) or you marked it as paid;
 * - a cost your purchases fill (food, transport): what you bought happened, the rest up to the average is still to come.
 */
export function monthSoFar(data: FinanceData, month: Month, now: Date = new Date()): MonthSoFar {
  const today = monthOf(now);
  const done: SpendItem[] = [];
  const later: SpendItem[] = [];
  for (const item of spendingIn(data, month, false)) {
    if (month < today) { done.push(item); continue; }
    if (month > today) { later.push(item); continue; }
    if (item.kind === 'plan') {
      const bought = item.createdAt && new Date(item.createdAt).getTime() <= now.getTime();
      (bought || data.paid[item.key] ? done : later).push(item);
      continue;
    }
    const fixed = data.fixed.find((each) => each.id === item.id);
    if (fixed && collectsPurchases(fixed)) {
      const spent = collectedIn(data, fixed, month);
      if (spent > 0) done.push({ ...item, cents: spent });
      if (item.cents > spent) later.push({ ...item, cents: item.cents - spent, estimate: true });
      continue;
    }
    (fixed?.actual?.[month] || data.paid[item.key] ? done : later).push(item);
  }
  const income = incomeTotal(data, month);
  const spent = done.reduce((sum, item) => sum + item.cents, 0);
  const pending = later.reduce((sum, item) => sum + item.cents, 0);
  return {
    income, spent, pending, balance: income - spent - pending,
    done: done.sort((a, b) => b.cents - a.cents), later: later.sort((a, b) => b.cents - a.cents),
  };
}

/**
 * What is already certain in a list of expenses: installments already on the bills and agreements
 * (fixed costs of the "Dívidas" category, like a renegotiation). Not the fixed costs and averages of the forecast.
 */
export function certainOf(items: SpendItem[]): number {
  return items.filter((item) => item.kind === 'plan' || item.category === 'debt').reduce((sum, item) => sum + item.cents, 0);
}

/** The categories of a list of expenses, biggest first (expenses with no category, like whole bills, are left out). */
export function byCategory(items: SpendItem[]): CategoryTotal[] {
  const counted = items.filter((item) => item.category !== 'cards');
  const total = counted.reduce((sum, item) => sum + item.cents, 0);
  const groups = new Map<SpendCategory, SpendItem[]>();
  for (const item of counted) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups.entries()]
    .map(([category, list]) => {
      const cents = list.reduce((sum, item) => sum + item.cents, 0);
      return { category, cents, share: total > 0 ? cents / total : 0, items: list };
    })
    .filter((group) => group.cents > 0)
    .sort((a, b) => b.cents - a.cents);
}

/** The biggest expenses that already happened this month (the purchases inside food and transport one by one). */
export function topSoFar(data: FinanceData, month: Month, now: Date = new Date(), count = 5): SpendItem[] {
  const today = monthOf(now);
  if (month > today) return topExpenses(data, month, false, count);
  const done = new Set(monthSoFar(data, month, now).done.map((item) => item.key));
  return topExpenses(data, month, false, 1000)
    .filter((item) => month < today || done.has(item.key)
      || (item.insideFixed !== undefined && !!item.createdAt && new Date(item.createdAt).getTime() <= now.getTime()))
    .slice(0, count);
}

// ---------- Where the money goes ----------

/** One thing that takes money in a month: an installment or a fixed cost. */
export interface SpendItem {
  key: string;
  kind: 'plan' | 'fixed';
  /** The plan's or the fixed cost's id. */
  id: string;
  name: string;
  /** For installments, the card it is paid with. */
  cardId?: string;
  category: SpendCategory;
  cents: number;
  /** Installments: which payment this is and how many there are. */
  number?: number;
  count?: number;
  /** Fixed costs whose value changes every month. */
  varies?: boolean;
  /** When it was added (installments and purchases only). */
  createdAt?: string;
  /** The fixed cost it is part of (then it is not counted again). */
  insideFixed?: string;
  /** Added by itself from a bank notification. */
  fromBank?: boolean;
  /** Still to come and only a guess (what is missing to reach the average of a cost like transport). */
  estimate?: boolean;
}

/** Everything that takes money in that month, biggest first. */
export function spendingIn(data: FinanceData, month: Month, worstCase = false): SpendItem[] {
  const estimate: Estimate = worstCase ? 'max' : 'mid';
  const items: SpendItem[] = [
    ...paymentsIn(data, month).map(({ plan, cents, number, count }) => ({
      key: paidKey('plan', plan.id, month), kind: 'plan' as const, id: plan.id, name: plan.name, cardId: plan.cardId,
      category: planCategory(plan, data), cents, number, count, createdAt: plan.createdAt,
    })),
    ...fixedIn(data, month).map((item) => ({
      key: paidKey('fixed', item.id, month), kind: 'fixed' as const, id: item.id, name: item.name,
      category: fixedItemCategory(item, collectsPurchases(item), data), cents: fixedMonthValue(data, item, month, estimate), cardId: item.cardId,
      varies: item.varies && item.minCents !== item.maxCents,
    })),
  ];
  return items.sort((a, b) => b.cents - a.cents);
}

export interface CategoryTotal {
  category: SpendCategory;
  cents: number;
  /** Part of everything that goes out in the month, from 0 to 1. */
  share: number;
  items: SpendItem[];
}

/**
 * How much goes to each category in that month, biggest first. Categories with nothing are left out.
 * Installments without a category (whole card bills and agreements from the spreadsheets) are left out too:
 * they are made of many different expenses, so they don't belong to any one category.
 * The parts are counted out of what has a category.
 */
export function spendingByCategory(data: FinanceData, month: Month, worstCase = false): CategoryTotal[] {
  const items = spendingIn(data, month, worstCase).filter((item) => item.category !== 'cards');
  const total = items.reduce((sum, item) => sum + item.cents, 0);
  const groups = new Map<SpendCategory, SpendItem[]>();
  for (const item of items) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups.entries()]
    .map(([category, list]) => {
      const cents = list.reduce((sum, item) => sum + item.cents, 0);
      return { category, cents, share: total > 0 ? cents / total : 0, items: list };
    })
    .filter((group) => group.cents > 0)
    .sort((a, b) => b.cents - a.cents);
}

/** Under the name of an expense: the card it is paid with ("Nubank · 1 de 11"), or "Gasto fixo · Itaú". */
export function spendDetail(data: FinanceData, item: SpendItem): string {
  const card = item.cardId ? data.cards.find((each) => each.id === item.cardId)?.name ?? 'Cartão apagado' : undefined;
  if (item.insideFixed) {
    const fixed = data.fixed.find((each) => each.id === item.insideFixed)?.name;
    return [card, fixed ? `Fixo ${fixed}` : '', item.fromBank ? 'automático' : ''].filter(Boolean).join(' · ');
  }
  if (item.fromBank) return [card, 'automático'].filter(Boolean).join(' · ');
  if (item.kind === 'fixed') return ['Gasto fixo', item.varies ? 'varia' : '', card ?? ''].filter(Boolean).join(' · ');
  if (item.count && item.count > 1) return item.number ? `${card} · ${item.number} de ${item.count}` : `${card} · ${item.count}x`;
  return card ?? '';
}

/**
 * "Maiores gastos": the biggest things the money went to.
 * Whole card bills and agreements (installments with no category) are left out,
 * because they are made of many expenses and would always be on top.
 */
export function topExpenses(data: FinanceData, month: Month, worstCase = false, count = 5): SpendItem[] {
  // "Comida" and "Transporte" are many purchases together, so they are not one expense:
  // they are left out, and each of their purchases can be on the list instead.
  // A cost counts as many purchases when your purchases fill it, or when some purchase was put inside it.
  const gathering = new Set([
    ...data.fixed.filter(collectsPurchases).map((item) => item.id),
    ...data.plans.map((plan) => plan.insideFixed).filter((id): id is string => !!id),
  ]);
  const insideFixed: SpendItem[] = paymentsIn(data, month, data.plans.filter((plan) => envelopeFor(data, plan, month)))
    .map(({ plan, cents, number, count: total }) => ({
      key: paidKey('plan', plan.id, month), kind: 'plan' as const, id: plan.id, name: plan.name, cardId: plan.cardId,
      category: planCategory(plan, data), cents, number, count: total, createdAt: plan.createdAt, insideFixed: envelopeFor(data, plan, month)?.id,
    }));
  return [...spendingIn(data, month, worstCase), ...insideFixed]
    .filter((item) => item.category !== 'cards' && !(item.kind === 'fixed' && gathering.has(item.id)))
    .sort((a, b) => b.cents - a.cents)
    .slice(0, count);
}

/**
 * The expenses made in that month (by the day you bought), newest first, with their whole value
 * (an expense in 3 installments shows the total and "3x"). Expenses that are part of a fixed cost are listed too.
 * Old installments from the spreadsheets have no day, so they are not here (they are in Cartões).
 */
export function expensesByDate(data: FinanceData, month: Month): SpendItem[] {
  return data.plans
    .filter((plan) => plan.createdAt && monthOf(new Date(plan.createdAt)) === month)
    .map((plan): SpendItem => ({
      key: `bought-${plan.id}`, kind: 'plan', id: plan.id, name: plan.name, cardId: plan.cardId,
      category: planCategory(plan, data), cents: plan.payments.reduce((sum, payment) => sum + payment.cents, 0),
      count: plan.payments.length, createdAt: plan.createdAt, insideFixed: envelopeFor(data, plan)?.id,
      fromBank: !!plan.fromBank,
    }))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/**
 * The card a fixed cost is paid with. Costs filled by purchases (food, transport) have none:
 * each purchase can be on a different card.
 */
export function fixedCardId(item: FixedExpense): string | undefined {
  return collectsPurchases(item) ? undefined : item.cardId;
}

/** Fixed costs paid with that card in the month. */
export function fixedOnCard(data: FinanceData, cardId: string, month: Month, worstCase = false): number {
  const estimate: Estimate = worstCase ? 'max' : 'mid';
  return fixedIn(data, month).filter((item) => fixedCardId(item) === cardId)
    .reduce((sum, item) => sum + fixedMonthValue(data, item, month, estimate), 0);
}

/**
 * The real expenses of a category in a month, for its screen: every purchase of that category
 * (also the ones that fill a fixed cost), newest first, and the fixed costs of it with a set value
 * (like the phone bill). Costs filled by purchases are not listed: their purchases are.
 */
export function categoryExpenses(data: FinanceData, month: Month, category: SpendCategory): SpendItem[] {
  const purchases = paymentsIn(data, month, data.plans)
    .filter(({ plan }) => planCategory(plan, data) === category)
    .map(({ plan, cents, number, count }): SpendItem => ({
      key: paidKey('plan', plan.id, month), kind: 'plan', id: plan.id, name: plan.name, cardId: plan.cardId,
      category, cents, number, count, createdAt: plan.createdAt, insideFixed: envelopeFor(data, plan, month)?.id,
    }))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.cents - a.cents);
  const fixed = fixedIn(data, month)
    .filter((item) => !collectsPurchases(item) && fixedItemCategory(item, false, data) === category)
    .map((item): SpendItem => ({
      key: paidKey('fixed', item.id, month), kind: 'fixed', id: item.id, name: item.name, cardId: item.cardId,
      category, cents: fixedValue(item, 'mid'),
    }));
  return [...purchases, ...fixed];
}

/** The value of your last single purchase of a category (like your last bus fare), or undefined. */
export function lastPurchaseCents(data: FinanceData, category: SpendCategory): number | undefined {
  const last = data.plans
    .filter((plan) => plan.category === category && plan.payments.length === 1 && plan.createdAt)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0];
  return last?.payments[0].cents;
}

/** Part of the month's spending (fixed costs + installments) that a value is, from 0 to 1. */
export function shareOfMonth(data: FinanceData, month: Month, cents: number, worstCase = false): number {
  const summary = monthSummary(data, month, worstCase);
  const total = summary.fixed + summary.plans;
  return total > 0 ? cents / total : 0;
}

// ---------- Paid marks ----------

export function paidKey(kind: 'plan' | 'fixed', id: string, month: Month): string {
  return `${kind}:${id}:${month}`;
}

/** How many bills of the month are marked as paid, out of how many. */
export function paidCount(data: FinanceData, month: Month): { paid: number; total: number } {
  const keys = [
    ...paymentsIn(data, month).map((item) => paidKey('plan', item.plan.id, month)),
    ...fixedIn(data, month).map((item) => paidKey('fixed', item.id, month)),
  ];
  return { paid: keys.filter((key) => data.paid[key]).length, total: keys.length };
}

// ---------- Making plans ----------

/** Equal payments, one per month, starting at "first". */
export function equalPayments(cents: number, count: number, first: Month): Payment[] {
  return Array.from({ length: Math.max(1, count) }, (_, index) => ({ month: addMonths(first, index), cents }));
}

const plainText = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * The search of "Todos os gastos".
 * - Only a number ("19"): the expenses of that day.
 * - A day and month ("19/12" or "19/dez"): that day.
 * - Anything else: the name, the card, the category or the value ("mc", "itau", "comida", "25,00").
 */
export function searchExpenses(data: FinanceData, items: SpendItem[], query: string): SpendItem[] {
  const text = plainText(query);
  if (!text) return items;
  const day = text.match(/^(\d{1,2})(?:\s*\/\s*(\d{1,2}|[a-z]{3,}))?$/);
  if (day) {
    const wanted = Number(day[1]);
    const monthPart = day[2];
    return items.filter((item) => {
      if (!item.createdAt) return false;
      const date = new Date(item.createdAt);
      if (date.getDate() !== wanted) return false;
      if (!monthPart) return true;
      return /^\d+$/.test(monthPart)
        ? date.getMonth() + 1 === Number(monthPart)
        : plainText(MONTH_NAMES[date.getMonth()]).startsWith(monthPart);
    });
  }
  return items.filter((item) => {
    const words = [item.name, spendDetail(data, item), categoryInfo(data, item.category).name, formatMoney(item.cents)];
    return words.some((word) => plainText(word).includes(text));
  });
}

const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/**
 * Only what goes through one card or account, for the bank filter of Início.
 * Costs filled by purchases (Comida, Transporte) are not on any card, so here their purchases count one by one.
 */
export function onlyCard(data: FinanceData, cardId: string): FinanceData {
  return {
    ...data,
    plans: data.plans.filter((plan) => plan.cardId === cardId).map(({ insideFixed: _inside, ...plan }) => plan),
    fixed: data.fixed.filter((item) => !collectsPurchases(item) && item.cardId === cardId),
  };
}

/**
 * The fixed cost with the real value of a month (it came with another value in a notification or a statement).
 * A notification wins over a statement: a statement never replaces what a notification said.
 * Notifications of the same month add up (Wellhub charges in parts); the same notification is not counted twice.
 */
export function withActual(item: FixedExpense, month: Month, cents: number, source: 'notification' | 'statement', key?: string): FixedExpense {
  const old = item.actual?.[month];
  let next: FixedActual;
  if (source === 'statement') {
    if (old?.source === 'notification') return item;
    next = { cents, source };
  } else if (old?.source === 'notification') {
    if (key && old.keys?.includes(key)) return item;
    next = { cents: old.cents + cents, source, keys: [...(old.keys ?? []), ...(key ? [key] : [])] };
  } else {
    next = { cents, source, ...(key ? { keys: [key] } : {}) };
  }
  return { ...item, actual: { ...(item.actual ?? {}), [month]: next } };
}

/**
 * Whether a charge of a fixed cost's shop is the fixed cost itself, or a separate purchase there.
 * Small charges (less than a third of the cost) are separate: a R$ 1,00 charge at the gym
 * is not the academy. The IOF of the cost (Claude's foreign tax) is part of it.
 */
export function isFixedCharge(item: FixedExpense, cents: number, description = ''): boolean {
  if (/\biof\b/i.test(description)) return true;
  return cents * 3 >= fixedValue(item, item.varies ? 'min' : 'mid');
}
