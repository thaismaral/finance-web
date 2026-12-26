import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import starting from '@/data/startingData.json';
import { paidKey, withActual } from './budget';
import { categoryList, ruleKey } from './categories';
import { monthForPurchase } from './invoice';
import type { Month } from './month';
import { applyUpdates } from './updates';
import { newId, type Card, type CategoryInfo, type FinanceData, type FixedExpense, type Income, type PayKind, type Plan, type PurchaseCategory } from './types';

/**
 * Where all the app's data lives while it runs, and how it is saved on the phone.
 * Everything is saved in one place on the phone (AsyncStorage) under the key below.
 * Nothing goes to the internet.
 */
export const STORAGE_KEY = 'finance-data';

/**
 * Whether the widget shows the month's balance. By default it shows only the month;
 * tapping it shows the value, and tapping again goes back to the month.
 */
const SHOW_BALANCE_KEY = 'widget-show-balance';

export async function isBalanceShown(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SHOW_BALANCE_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function toggleBalanceShown(): Promise<boolean> {
  const shown = !(await isBalanceShown());
  await AsyncStorage.setItem(SHOW_BALANCE_KEY, shown ? '1' : '0');
  return shown;
}

/** The data the app starts with the first time it opens (src/data/startingData.json). */
export function startingData(): FinanceData {
  const file = starting as Partial<FinanceData>;
  return applyUpdates({
    userName: file.userName ?? '',
    cards: file.cards ?? [],
    plans: file.plans ?? [],
    incomes: file.incomes ?? [],
    fixed: file.fixed ?? [],
    paid: {},
    worstCase: false,
  });
}

interface Actions {
  saveCard: (card: Card) => void;
  /** Deletes the card and everything paid with it. */
  deleteCard: (id: string) => void;
  savePlan: (plan: Plan) => void;
  deletePlan: (id: string) => void;
  saveIncome: (income: Income) => void;
  deleteIncome: (id: string) => void;
  saveFixed: (item: FixedExpense) => void;
  deleteFixed: (id: string) => void;
  /** Replaces everything with a backup (src/lib/backup.ts). */
  replaceAll: (data: FinanceData) => void;
  togglePaid: (kind: 'plan' | 'fixed', id: string, month: Month) => void;
  setWorstCase: (value: boolean) => void;
  /** Creates or changes a category ("Com o quê?"). */
  saveCategory: (category: CategoryInfo) => void;
  /** Deletes a category: its expenses, fixed costs and rules go to "Outros". */
  deleteCategory: (id: string) => void;
  /** The real value of a fixed cost in a month (see withActual in budget.ts). */
  setFixedActual: (id: string, month: Month, cents: number, source: 'notification' | 'statement', key?: string) => void;
  /** "Sempre colocar nessa categoria": next time this name comes, it gets that category. Undefined removes it. */
  setCategoryRule: (name: string, category: string | undefined) => void;
  /** A single purchase (from the widget). Returns the month it counts in. */
  addPurchase: (
    cardId: string, kind: PayKind, cents: number, name: string, category?: PurchaseCategory, date?: Date, fromBank?: string,
  ) => Month | undefined;
}

export type FinanceState = FinanceData & Actions & { loaded: boolean };

/** Puts an item in the list, replacing the one with the same id. */
function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((old) => old.id === item.id) ? list.map((old) => (old.id === item.id ? item : old)) : [...list, item];
}

/** Called after every change (the widget listens to it, see src/widget/update.ts). */
let onChange: ((data: FinanceData) => void) | undefined;
export function setOnChange(listener: (data: FinanceData) => void) {
  onChange = listener;
}

export const useFinance = create<FinanceState>()(
  persist(
    (set, get) => {
      const change = (update: (state: FinanceState) => Partial<FinanceData>) => {
        set((state) => update(state));
        onChange?.(dataOf(get()));
      };

      return {
        ...startingData(),
        loaded: false,

        saveCard: (card) => change((state) => ({ cards: upsert(state.cards, card) })),
        deleteCard: (id) => change((state) => ({
          cards: state.cards.filter((card) => card.id !== id),
          plans: state.plans.filter((plan) => plan.cardId !== id),
        })),
        savePlan: (plan) => change((state) => ({ plans: upsert(state.plans, plan) })),
        deletePlan: (id) => change((state) => ({ plans: state.plans.filter((plan) => plan.id !== id) })),
        saveIncome: (income) => change((state) => ({ incomes: upsert(state.incomes, income) })),
        deleteIncome: (id) => change((state) => ({ incomes: state.incomes.filter((income) => income.id !== id) })),
        saveFixed: (item) => change((state) => ({ fixed: upsert(state.fixed, item) })),
        deleteFixed: (id) => change((state) => ({ fixed: state.fixed.filter((item) => item.id !== id) })),
        replaceAll: (data) => change(() => withDefaults(data)),
        togglePaid: (kind, id, month) => change((state) => {
          const key = paidKey(kind, id, month);
          const paid = { ...state.paid };
          if (paid[key]) delete paid[key];
          else paid[key] = true;
          return { paid };
        }),
        setWorstCase: (value) => change(() => ({ worstCase: value })),
        saveCategory: (category) => change((state) => ({ categories: upsert(categoryList(state), category) })),
        deleteCategory: (id) => change((state) => {
          if (id === 'other') return {};
          const rules = Object.fromEntries(Object.entries(state.categoryRules ?? {}).filter(([, value]) => value !== id));
          return {
            categories: categoryList(state).filter((item) => item.id !== id),
            plans: state.plans.map((plan) => (plan.category === id ? { ...plan, category: 'other' } : plan)),
            fixed: state.fixed.map((item) => (item.category === id ? { ...item, category: 'other' } : item)),
            categoryRules: rules,
          };
        }),
        setFixedActual: (id, month, cents, source, key) => change((state) => ({
          fixed: state.fixed.map((item) => (item.id === id ? withActual(item, month, cents, source, key) : item)),
        })),
        setCategoryRule: (name, category) => change((state) => {
          const key = ruleKey(name);
          if (!key) return {};
          const rules = { ...(state.categoryRules ?? {}) };
          if (category) rules[key] = category;
          else delete rules[key];
          return { categoryRules: rules };
        }),
        addPurchase: (cardId, kind, cents, name, category, date = new Date(), fromBank) => {
          const card = get().cards.find((item) => item.id === cardId);
          if (!card) return undefined;
          const month = monthForPurchase(card, kind, date);
          change((state) => ({
            plans: [...state.plans, { id: newId(), name: name.trim() || 'Compra', cardId, kind, payments: [{ month, cents }], category, createdAt: date.toISOString(),
              ...(fromBank ? { fromBank } : {}) }],
          }));
          return month;
        },
      };
    },
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      // Saves only the data, not the functions or the "loaded" flag.
      partialize: (state) => dataOf(state),
      // Saved data from an older version: fills in what it doesn't have yet (like the card icons).
      merge: (saved, current) => ({ ...current, ...withDefaults(saved as Partial<FinanceData>) }),
      onRehydrateStorage: () => () => {
        useFinance.setState({ loaded: true });
      },
    },
  ),
);

/** Waits until the saved data is loaded into the store (the widget can run while the app is closed). */
export async function loadedStore() {
  if (!useFinance.persist.hasHydrated()) await useFinance.persist.rehydrate();
  return useFinance.getState();
}

/** Only the data part of the state. */
export function dataOf(state: FinanceData): FinanceData {
  return {
    userName: state.userName,
    cards: state.cards,
    plans: state.plans,
    incomes: state.incomes,
    fixed: state.fixed,
    paid: state.paid,
    worstCase: state.worstCase,
    ...(state.cleared ? { cleared: state.cleared } : {}),
    ...(state.categories ? { categories: state.categories } : {}),
    ...(state.categoryRules ? { categoryRules: state.categoryRules } : {}),
  };
}

/**
 * Fills in what older saved data doesn't have.
 * Card icons came later: a card without one gets the icon of the same card in startingData.json.
 * One-time data changes (src/lib/updates.ts) are applied here too.
 */
export function withDefaults(saved: Partial<FinanceData> | undefined): FinanceData {
  const base = startingData();
  if (!saved) return base;
  const data = { ...base, ...saved } as FinanceData;
  data.cards = (data.cards ?? []).map((card) =>
    card.icon ? card : { ...card, icon: base.cards.find((item) => item.id === card.id)?.icon ?? 'letters' });
  return applyUpdates(data);
}

/**
 * Reads the saved data straight from the phone's storage.
 * Used by the widget, which can run while the app is closed.
 */
export async function readSavedData(): Promise<FinanceData> {
  try {
    const text = await AsyncStorage.getItem(STORAGE_KEY);
    if (!text) return startingData();
    const saved = JSON.parse(text) as { state?: FinanceData };
    return withDefaults(saved.state);
  } catch {
    return startingData();
  }
}
