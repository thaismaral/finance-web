import type { CategoryInfo, FinanceData, FixedExpense, FixedIcon, Plan, PurchaseCategory } from './types';

/**
 * What the money is spent on, for "Para onde vai" on Início.
 * - Purchases have the category picked in "Com o quê?" (or a rule: "sempre colocar Gran Coffee em Comida").
 * - Installments without a category count as "Cartões e acordos"; renegotiations and the account limit as "Dívidas".
 * - Fixed costs get the category you picked, or one from their drawing (the bus is transport...).
 * You can create, rename, redraw and delete categories (except "Outros"); then the list lives in the data.
 */
export type SpendCategory = string;

/** The categories that come with the app (their names and looks can be changed). */
export const CATEGORY_LABEL: Record<string, string> = {
  cards: 'Cartões e acordos',
  food: 'Comida',
  market: 'Mercado',
  transport: 'Transporte',
  health: 'Saúde',
  home: 'Casa',
  fun: 'Lazer',
  shopping: 'Compras',
  other: 'Outros',
  phone: 'Celular',
  subscriptions: 'Assinaturas',
  debt: 'Dívidas',
};

/** The drawing and the color of each one (light colors, with the drawing in dark on top). */
export const CATEGORY_LOOK: Record<string, { icon: string; color: string }> = {
  cards: { icon: 'card', color: '#F2896F' },
  transport: { icon: 'bus', color: '#9FD6EE' },
  food: { icon: 'food', color: '#FCE29E' },
  health: { icon: 'heart', color: '#B5E3C8' },
  phone: { icon: 'phone', color: '#CDEBF7' },
  subscriptions: { icon: 'music', color: '#FBC3CF' },
  market: { icon: 'cart', color: '#C9EDD8' },
  home: { icon: 'home', color: '#BFE4F4' },
  fun: { icon: 'smile', color: '#FFC9B8' },
  shopping: { icon: 'bag', color: '#F9B4C4' },
  debt: { icon: 'file', color: '#FFD0DA' },
  other: { icon: 'dots', color: '#F4E4E6' },
};

/** The ones you can pick in "Com o quê?" when nothing was changed yet. */
export const PURCHASE_CATEGORIES: PurchaseCategory[] = ['subscriptions', 'home', 'food', 'shopping', 'fun', 'market', 'health', 'transport', 'other'];

/** Categories only the app uses (not in "Com o quê?"). */
const SYSTEM = ['cards', 'phone', 'debt'];

const byName = (a: CategoryInfo, b: CategoryInfo) =>
  Number(a.id === 'other') - Number(b.id === 'other') || a.name.localeCompare(b.name, 'pt-BR');

/** The categories you can pick, in alphabetical order with "Outros" last. */
export function categoryList(data: Pick<FinanceData, 'categories'>): CategoryInfo[] {
  const list = data.categories ?? PURCHASE_CATEGORIES.map((id) => ({ id, name: CATEGORY_LABEL[id], ...CATEGORY_LOOK[id] }));
  const withOther = list.some((item) => item.id === 'other') ? list : [...list, { id: 'other', name: 'Outros', ...CATEGORY_LOOK.other }];
  return [...withOther].sort(byName);
}

/** Name, drawing and color of a category. One that was deleted (or unknown) shows as "Outros". */
export function categoryInfo(data: Pick<FinanceData, 'categories'>, id: string): CategoryInfo {
  const found = categoryList(data).find((item) => item.id === id);
  if (found) return found;
  if (SYSTEM.includes(id)) return { id, name: CATEGORY_LABEL[id], ...CATEGORY_LOOK[id] };
  return categoryList(data).find((item) => item.id === 'other')!;
}

/** The category an expense counts in: its own, or "Outros" when that one was deleted. */
export function knownCategory(data: Pick<FinanceData, 'categories'>, id: string): SpendCategory {
  return categoryInfo(data, id).id;
}

/** The key of a shop's name for the "always" rules ("Gran Coffee" and "GRAN COFFEE" are the same). */
export function ruleKey(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** The category you said to always use for that name ("sempre colocar"). */
export function ruledCategory(data: Pick<FinanceData, 'categoryRules' | 'categories'>, name: string): PurchaseCategory | undefined {
  const id = data.categoryRules?.[ruleKey(name)];
  return id && categoryList(data).some((item) => item.id === id) ? id : undefined;
}

const FIXED_CATEGORY: Record<FixedIcon, SpendCategory> = {
  heart: 'health',
  bus: 'transport',
  food: 'food',
  phone: 'subscriptions', // the phone bill (Vivo) counts as a subscription
  music: 'subscriptions',
  cloud: 'subscriptions',
  home: 'home',
  calendar: 'other',
};

export function fixedCategory(icon: FixedIcon): SpendCategory {
  return FIXED_CATEGORY[icon] ?? 'other';
}

/**
 * The category a fixed cost counts in: the one you picked, or the one from its drawing.
 * Costs filled by purchases (Comida, Transporte) are always the category of their drawing.
 */
export function fixedItemCategory(item: FixedExpense, collects: boolean, data?: Pick<FinanceData, 'categories'>): SpendCategory {
  const id = (!collects && item.category) || fixedCategory(item.icon);
  return data ? knownCategory(data, id) : id;
}

/** Categories whose purchases can fill a fixed cost ("Outros" is a mix, and subscriptions are fixed costs themselves). */
export function canGatherPurchases(category: SpendCategory): boolean {
  return ['food', 'market', 'transport', 'health', 'home', 'fun', 'shopping'].includes(category);
}

export function planCategory(plan: Plan, data?: Pick<FinanceData, 'categories'>): SpendCategory {
  if (!plan.category) return 'cards';
  return data ? knownCategory(data, plan.category) : plan.category;
}

/** Words in a shop's name that say what it is ("TRANSP COLET" is transport). Checked in this order. */
const MERCHANT_WORDS: [PurchaseCategory, string[]][] = [
  ['subscriptions', ['netflix', 'spotify', 'anthropic', 'claude', 'youtube', 'disney', 'hbo', 'deezer', 'icloud', 'crunchyroll', 'prime video']],
  ['transport', ['transp', 'colet', 'uber', '99 ', '99app', 'metro', 'onibus', 'urbs', 'posto', 'combust', 'estacion']],
  ['health', ['droga', 'farma', 'raia', 'panvel', 'clinic', 'hospital', 'laborat', 'odonto']],
  ['shopping', ['shopee', 'amazon', 'shein', 'tiktok', 'mercadolivre', 'mercado livre', 'renner', 'riachuelo', 'magalu', 'magazine', 'aliexpress', 'rommanel']],
  ['market', ['festval', 'mercado', 'supermerc', 'condor', 'atacad', 'carrefour', 'assai', 'muffato', 'hortifruti', 'angeloni']],
  ['food', ['cafe', 'coffee', 'lanch', 'restaur', 'pizz', 'burger', 'mcdonald', 'ifood', 'veg', 'subway', 'padaria', 'panific', 'sushi', 'doce', 'bar ', 'acai', 'sorvet', 'food']],
  ['fun', ['cinema', 'ingresso', 'steam', 'playstation', 'xbox', 'show', 'teatro']],
  ['home', ['leroy', 'tok stok', 'casa ', 'eletro', 'copel', 'sanepar']],
];

/** Guesses what a purchase was from the shop's name, or undefined. */
export function guessCategory(merchant: string): PurchaseCategory | undefined {
  const name = ` ${merchant.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()} `;
  return MERCHANT_WORDS.find(([, words]) => words.some((word) => name.includes(word)))?.[0];
}
