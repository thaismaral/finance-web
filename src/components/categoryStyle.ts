import { categoryInfo } from '@/lib/categories';
import type { FinanceData } from '@/lib/types';
import type { IconName } from './Icon';

/** Name, drawing and color of a category, as the screens draw it. */
export function categoryLook(data: Pick<FinanceData, 'categories'>, id: string): { name: string; icon: IconName; color: string } {
  const info = categoryInfo(data, id);
  return { name: info.name, icon: info.icon as IconName, color: info.color };
}

/** The drawings you can pick for a category. */
export const CATEGORY_ICONS: IconName[] = [
  'food', 'cart', 'bus', 'heart', 'home', 'smile', 'bag', 'music', 'phone', 'cloud', 'card', 'file', 'calendar', 'trend', 'dots',
];

/** The colors you can pick for a category (light, so the dark drawing shows on top). */
export const CATEGORY_COLORS = ['#FBC3CF', '#F9B4C4', '#FFC9B8', '#C9EDD8', '#FFD0DA', '#FCE29E', '#F6CF74', '#B5E3C8', '#9FD6EE', '#BFE4F4', '#CDEBF7', '#F4E4E6'];
