import type { Month } from './month';

/**
 * In which month the money of a credit card bill really leaves your account,
 * compared to the month in the bill's name.
 * Example (Nubank): the "January bill" is paid in December → "before".
 */
export type InvoiceRule = 'same' | 'before' | 'after';

/** A bank card or account (Nubank, Itaú...). */
export interface Card {
  id: string;
  name: string;
  /** Two letters shown in the colored square ("Nu"). */
  short: string;
  /** Position in the color list (theme.ts → cardColors). */
  color: number;
  credit: boolean;
  checking: boolean;
  agreement: boolean;
  /** Day the credit card bill closes (optional). */
  closingDay?: number;
  /** Day the credit card bill is due (optional). */
  dueDay?: number;
  rule: InvoiceRule;
  /** Drawing in the colored square (components/cardIcons.ts). "letters" or empty: shows `short`. */
  icon?: CardIcon;
  /** Left out of the home screen widget (like a card you only pay off now). */
  hideInWidget?: boolean;
}

export type CardIcon = 'letters' | 'moon' | 'stone' | 'coins' | 'ring' | 'diamond' | 'triangle' | 'doc' | 'bank' | 'bag'
  | 'piggy' | 'wallet' | 'card' | 'sparkle' | 'heart' | 'flower' | 'bolt' | 'crown' | 'gift' | 'plane' | 'house' | 'leaf';

/** How something was paid. */
export type PayKind = 'credit' | 'debit' | 'checking' | 'agreement';

/** One month of something you pay. */
export interface Payment {
  month: Month;
  cents: number;
}

/**
 * Something paid in one or more months: an installment purchase, a debt agreement
 * or a single purchase (one payment only).
 */
export interface Plan {
  id: string;
  name: string;
  cardId: string;
  kind: PayKind;
  payments: Payment[];
  /**
   * What the money was spent on ("Com o quê?"). "debt" is for renegotiations and the account limit.
   * Without it, it counts as "Cartões e acordos".
   */
  category?: PlanCategory;
  /** When it was added (ISO date), to list the month's expenses by date. Old ones have none. */
  createdAt?: string;
  /**
   * The id of a fixed cost this expense is part of (like food inside the fixed "Comida").
   * It is listed, but not counted again in the month's totals.
   */
  insideFixed?: string;
  /** Added by itself from a bank notification (its key), so it is not added twice. */
  fromBank?: string;
}

/** The choices in "Com o quê?" of the quick purchase. */
/** Paying off a debt: a renegotiation, a split bill, the account limit. Not picked in "Com o quê?". */
export type PlanCategory = PurchaseCategory | 'debt';

/** A category's id: one of the app's ('food', 'market', 'transport', 'health', 'home', 'fun', 'shopping', 'subscriptions', 'other') or one you created. */
export type PurchaseCategory = string;

/** A category you can pick ("Com o quê?"), with its name, drawing and color. */
export interface CategoryInfo {
  id: string;
  name: string;
  /** A drawing of components/Icon.tsx. */
  icon: string;
  color: string;
}

/** Money that comes in. */
export interface Income {
  id: string;
  name: string;
  cents: number;
  /** true = every month from "from" (until "until", if set); false = only in the month "from". */
  monthly: boolean;
  from: Month;
  until?: Month;
}

export type FixedIcon = 'heart' | 'bus' | 'music' | 'phone' | 'food' | 'cloud' | 'home' | 'calendar';

/** A cost that repeats every month (phone, transport...). */
export interface FixedExpense {
  id: string;
  name: string;
  icon: FixedIcon;
  cents: number;
  /** When true, the value changes every month, between minCents and maxCents. */
  varies: boolean;
  minCents: number;
  maxCents: number;
  from: Month;
  until?: Month;
  /** The card or account it is paid with, if you said so. */
  cardId?: string;
  /** Paid on credit or debit on that card. */
  payKind?: 'credit' | 'debit';
  /**
   * When true, your purchases of the same category fill this cost (food purchases fill "Comida"):
   * the month's value becomes what you really spent, and the average of the last months is the forecast.
   * Not set: costs that vary do it, costs with a set value don't.
   */
  collects?: boolean;
  /**
   * The category you picked, for costs with a set value (Vivo can be "Assinaturas"; an agreement is "debt").
   * Not set: it comes from the drawing. Costs filled by purchases are always their own category.
   */
  category?: PlanCategory;
  /**
   * The real value of a month, when the charge came with another value (R$ 105,00 instead of R$ 100,00).
   * A bank notification wins over a statement, and both win over the fixed value.
   */
  actual?: Partial<Record<Month, FixedActual>>;
}

export interface FixedActual {
  cents: number;
  source: 'notification' | 'statement';
  /** The notifications already counted (a cost charged in parts, like Wellhub, adds them up). */
  keys?: string[];
}

/** Everything the app saves. */
export interface FinanceData {
  userName: string;
  cards: Card[];
  plans: Plan[];
  incomes: Income[];
  fixed: FixedExpense[];
  /** What you marked as paid. Keys made by paidKey() in budget.ts. */
  paid: Record<string, true>;
  /** Projection with the most expensive value of each cost that varies. */
  worstCase: boolean;
  /** Marks of one-time clean-ups already done (see clearExpenses in updates.ts). */
  cleared?: string[];
  /** The categories, once you created, changed or deleted one (otherwise the app's own). */
  categories?: CategoryInfo[];
  /** "Sempre colocar nessa categoria": shop name (see ruleKey) → category. */
  categoryRules?: Record<string, string>;
}

/** Makes a new unique id. */
export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
