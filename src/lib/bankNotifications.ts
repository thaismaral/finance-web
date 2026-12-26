import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { Platform, ToastAndroid } from 'react-native';

import { cardForApp, fixedForMerchant, parseBankNote, prettyMerchant, type BankNote } from './bankParse';
import { collectsPurchases, isFixedCharge } from './budget';
import { categoryList, guessCategory, ruledCategory } from './categories';
import { monthForPurchase } from './invoice';
import { formatMoney } from './money';
import { loadedStore } from './store';
import type { PurchaseCategory } from './types';

/**
 * Purchases from the bank notifications, added by themselves.
 * The Android part (modules/bank-notifications) saves the bank notifications that mention R$;
 * this reads them when the app opens and when the widgets update, and adds the purchases.
 */
interface Native {
  hasAccess(): boolean;
  openSettings(): boolean;
  takePending(): string;
}
const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('BankNotifications') : null;

/** Whether "Acesso às notificações" is on for Finance (false where it can't be). */
export function hasNotificationAccess(): boolean {
  try {
    return native?.hasAccess() ?? false;
  } catch {
    return false;
  }
}

/** Opens the Android screen to turn it on. */
export function openNotificationAccess() {
  try {
    native?.openSettings();
  } catch {
    // Old phone or blocked by the system: nothing to do.
  }
}

/** What happened to each notification, for the screen "Notificações lidas" (the last 100). */
export interface NoteLog {
  time: number;
  app: string;
  text: string;
  result: string;
}
const LOG_KEY = 'bank-notification-log';
const LOG_MAX = 100;

export async function readNoteLog(): Promise<NoteLog[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(LOG_KEY)) ?? '[]') as NoteLog[];
  } catch {
    return [];
  }
}

const HOURS_3 = 3 * 60 * 60 * 1000;
let running: Promise<number> | undefined;

/** Reads the waiting notifications and adds the purchases. Returns how many were added. */
export function syncBankNotifications(): Promise<number> {
  running ??= sync().finally(() => {
    running = undefined;
  });
  return running;
}

async function sync(): Promise<number> {
  if (!native) return 0;
  let notes: BankNote[];
  try {
    notes = JSON.parse(native.takePending()) as BankNote[];
  } catch {
    return 0;
  }
  if (!notes.length) return 0;

  const store = await loadedStore();
  const log: NoteLog[] = [];
  const added: number[] = [];
  const seen = new Set<string>();

  for (const note of notes) {
    const text = `${note.title} · ${note.bigText || note.text}`;
    const id = `${note.key ?? ''}|${note.bigText || note.text}`;
    const record = (result: string) => log.push({ time: note.time, app: note.app, text, result });
    if (seen.has(id)) continue; // the same notification shown twice (like a group summary)
    seen.add(id);

    const parsed = parseBankNote(note, store.userName);
    if (parsed.kind === 'ignore') {
      record(`Ignorada: ${parsed.reason}`);
      continue;
    }
    const data = await loadedStore();
    const cardId = cardForApp(note.app);
    const card = data.cards.find((item) => item.id === cardId);
    if (!card) {
      record('Ignorada: o app não tem esse cartão');
      continue;
    }
    if (data.plans.some((plan) => plan.fromBank === id)) {
      record('Já tinha sido lançada');
      continue;
    }
    // Already added by hand (or by the "Passagem" widget) around that time, with the same value and card.
    // Only one typed by you and not yet matched to another notification: two real fares (going and coming back)
    // have two notifications, and the second one is added.
    const twin = data.plans.find((plan) => plan.cardId === card.id && plan.payments.length === 1 && !plan.fromBank
      && plan.payments[0].cents === parsed.cents && plan.createdAt
      && Math.abs(new Date(plan.createdAt).getTime() - note.time) < HOURS_3);
    if (twin) {
      data.savePlan({ ...twin, fromBank: id });
      record(`Já estava lançada: ${twin.name}`);
      continue;
    }
    // A small charge at the shop of a fixed cost (like R$ 1,00 at the gym) is a separate purchase, not the cost.
    const fixed = fixedForMerchant(parsed.merchant, data.fixed, collectsPurchases);
    if (fixed && isFixedCharge(fixed, parsed.cents, parsed.merchant)) {
      // Not a new expense, but the real value of the fixed cost this month (it wins over a statement).
      const kindHere = parsed.payKind === 'checking' && !card.checking ? 'debit' : parsed.payKind;
      const month = monthForPurchase(card, kindHere, new Date(note.time));
      data.setFixedActual(fixed.id, month, parsed.cents, 'notification', id);
      record(`Gasto fixo ${fixed.name}: ${formatMoney(parsed.cents)}`);
      continue;
    }
    const name = prettyMerchant(parsed.merchant);
    // Your rule ("sempre colocar") first, then the last category you gave that name, then a guess from the name.
    const guess = guessCategory(parsed.merchant);
    const category = ruledCategory(data, name) ?? learnedCategory(data.plans, name)
      ?? (guess && categoryList(data).some((item) => item.id === guess) ? guess : undefined) ?? 'other';
    const kind = parsed.payKind === 'checking' && !card.checking ? 'debit' : parsed.payKind;
    data.addPurchase(card.id, kind, parsed.cents, name, category, new Date(note.time), id);
    added.push(parsed.cents);
    record(`Lançada: ${name}, ${formatMoney(parsed.cents)}`);
  }

  try {
    const old = await readNoteLog();
    await AsyncStorage.setItem(LOG_KEY, JSON.stringify([...log.reverse(), ...old].slice(0, LOG_MAX)));
  } catch {
    // The log is only for checking: losing it changes nothing.
  }
  if (added.length) {
    try {
      ToastAndroid.show(
        added.length === 1 ? `Gasto de ${formatMoney(added[0])} adicionado do banco` : `${added.length} gastos adicionados do banco`,
        ToastAndroid.SHORT,
      );
    } catch {
      // Some phones don't show these messages: the purchases are added anyway.
    }
  }
  return added.length;
}

/** The category you used last time for a purchase with the same name (the app learns from your edits). */
function learnedCategory(plans: { name: string; category?: string; createdAt?: string }[], name: string): PurchaseCategory | undefined {
  return [...plans]
    .filter((plan) => plan.category && plan.category !== 'debt' && plan.name.toLowerCase() === name.toLowerCase())
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0]?.category as PurchaseCategory | undefined;
}
