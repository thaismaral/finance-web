import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { monthSummary } from './budget';
import { addMonths, currentMonth, type Month } from './month';
import type { FinanceData } from './types';

/**
 * The month summary the Wishlist app reads, to show what buying something does to each month.
 * Finance saves it on the phone after every change (modules/wishlist-share) and only the Wishlist,
 * signed with the same key, can read it. Nothing goes to the internet.
 */
export interface WishlistSummaryMonth {
  month: Month;
  income: number;
  fixed: number;
  plans: number;
  /** What is left at the end of the month, in cents (negative = missing money). */
  balance: number;
  balanceLow: number;
  balanceHigh: number;
}

export interface WishlistSummary {
  version: 1;
  /** When Finance made it (ISO date). */
  generatedAt: string;
  worstCase: boolean;
  months: WishlistSummaryMonth[];
}

/** How many months, from the current one, go in the summary. */
export const SUMMARY_MONTHS = 24;

export function buildSummary(data: FinanceData, from: Month = currentMonth(), count = SUMMARY_MONTHS, now = new Date()): WishlistSummary {
  const months: WishlistSummaryMonth[] = [];
  for (let index = 0; index < count; index++) {
    const month = addMonths(from, index);
    const summary = monthSummary(data, month, data.worstCase, from);
    months.push({
      month,
      income: summary.income,
      fixed: summary.fixed,
      plans: summary.plans,
      balance: summary.balance,
      balanceLow: summary.balanceLow,
      balanceHigh: summary.balanceHigh,
    });
  }
  return { version: 1, generatedAt: now.toISOString(), worstCase: data.worstCase, months };
}

interface Native {
  publish(json: string): boolean;
}
const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('WishlistShare') : null;

let timer: ReturnType<typeof setTimeout> | undefined;

/** Saves the summary for the Wishlist (waits a moment, so many quick changes save once). */
export function publishForWishlist(data: FinanceData) {
  if (!native) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      native.publish(JSON.stringify(buildSummary(data)));
    } catch {
      // The phone refused to save: the Wishlist keeps the last summary it read.
    }
  }, 500);
}
