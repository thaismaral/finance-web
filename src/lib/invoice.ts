import { addMonths, monthOf, type Month } from './month';
import type { Card, InvoiceRule, PayKind } from './types';

/**
 * Credit card bills have a name ("January bill") that is not always the month
 * the money leaves. Each card says how that works with its `rule`.
 */

const OFFSET: Record<InvoiceRule, number> = { same: 0, before: -1, after: 1 };

/** The month that counts in your budget for a bill with that name. */
export function monthForInvoice(card: Card, invoiceName: Month): Month {
  return addMonths(invoiceName, OFFSET[card.rule]);
}

/**
 * The name of the bill a purchase on that day goes into, like the bank shows it.
 * Needs the card's closing and due days; without them, returns undefined.
 * - Bought before the closing day: goes into the bill that closes this month.
 * - Bought on the closing day or after: goes into the next one.
 * The bill is named after the month it is due.
 */
export function invoiceNameFor(card: Card, date: Date): Month | undefined {
  if (!card.closingDay || !card.dueDay) return undefined;
  const thisMonth = monthOf(date);
  const closesIn = date.getDate() < card.closingDay ? thisMonth : addMonths(thisMonth, 1);
  return card.dueDay > card.closingDay ? closesIn : addMonths(closesIn, 1);
}

/**
 * In which month a purchase counts in your budget.
 * Debit and account purchases count in the month they happen.
 * Credit purchases follow the bill (when the card has its days set);
 * without the days, they also count in the month they happen.
 */
export function monthForPurchase(card: Card, kind: PayKind, date: Date): Month {
  if (kind !== 'credit') return monthOf(date);
  const name = invoiceNameFor(card, date);
  return name ? monthForInvoice(card, name) : monthOf(date);
}
