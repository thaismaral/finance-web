import { parseMoney } from './money';
import type { FixedExpense, PayKind } from './types';

/** A notification from a bank app, as the phone saved it (modules/bank-notifications). */
export interface BankNote {
  app: string;
  title: string;
  text: string;
  bigText?: string;
  /** When it arrived (milliseconds). */
  time: number;
  key?: string;
}

export type ParsedNote =
  | { kind: 'purchase'; cents: number; merchant: string; payKind: PayKind }
  | { kind: 'ignore'; reason: string };

/** Which of your cards a bank app is (by the card ids of startingData.json). */
export function cardForApp(app: string): string | undefined {
  if (app.includes('itau')) return 'itau';
  if (app.includes('nu.production') || app.includes('nubank')) return 'nubank';
  if (app.includes('mercadopago')) return 'mercadopago';
  return undefined;
}

const VALUE = 'R\\$\\s*([\\d.]+,\\d{2})';

/**
 * Reads a bank notification. Known texts:
 * - Itaú card: "Olá! Compra aprovada de R$ 10,00 em LOJA EXEMPLO no dia 05/01 às 10:00 no seu cartão Itau. Boas compras."
 * - Itaú Pix: "Você enviou R$ 25,00 para LOJA EXEMPLO LTDA, CNPJ 00.000.000/0001-00."
 * - Nubank card (common text, not seen yet): "Compra de R$ 10,00 APROVADA em LOJA EXEMPLO para o cartão com final 1234."
 * Declined purchases, payments received, transfers in and Pix to yourself are not expenses.
 */
export function parseBankNote(note: BankNote, userName = ''): ParsedNote {
  const text = `${note.title} ${note.bigText || note.text}`.replace(/\s+/g, ' ').trim();
  const lower = text.toLowerCase();
  if (/negad|recusad|cancelad|estorn|recebe|recebid|agendad|lembrete|fatura/.test(lower)) {
    return { kind: 'ignore', reason: 'não é um gasto' };
  }

  const card = new RegExp(`compra aprovada de ${VALUE} em (.+?) no dia`, 'i').exec(text)
    ?? new RegExp(`compra de ${VALUE} aprovada em (.+?)(?: para o cart| no cart|\\.|$)`, 'i').exec(text)
    ?? new RegExp(`compra (?:de|no valor de) ${VALUE} (?:em|no) (.+?)(?: foi aprovada| aprovada| no cart|\\.|$)`, 'i').exec(text);
  if (card) {
    const cents = parseMoney(card[1]);
    if (cents) return { kind: 'purchase', cents, merchant: card[2].trim(), payKind: 'credit' };
  }

  const pix = new RegExp(`voc[eê] (?:enviou|pagou|transferiu) ${VALUE} (?:para|a|ao|à) (.+?)(?:, (?:cpf|cnpj)|\\.|$)`, 'i').exec(text);
  if (pix) {
    const cents = parseMoney(pix[1]);
    const who = pix[2].trim();
    const first = userName.trim().split(/\s+/)[0]?.toLowerCase();
    if (first && who.toLowerCase().startsWith(first)) return { kind: 'ignore', reason: 'Pix pra você mesma' };
    if (cents) return { kind: 'purchase', cents, merchant: who, payKind: 'checking' };
  }

  return { kind: 'ignore', reason: 'texto que o app ainda não entende' };
}

/** "TRANSP COLET*Rec de Di" → "Transp Colet Rec De Di": nicer to read in the lists. */
export function prettyMerchant(merchant: string): string {
  return merchant
    .replace(/[*_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) => space + letter.toUpperCase());
}

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Other names a fixed cost shows up with on the card ("ANTHROPIC* SUB" is "Claude"). */
const FIXED_ALIASES: Record<string, string[]> = {
  claude: ['anthropic', 'claude'],
  vivo: ['vivo', 'telefonica'],
  google: ['google'],
  spotify: ['spotify'],
  academia: ['wellhub', 'gympass'],
};

/**
 * The fixed cost with a set value that this charge is (the Vivo bill, Spotify...), if any:
 * those are already counted, so the charge is not added again.
 */
export function fixedForMerchant(merchant: string, fixed: FixedExpense[], collects: (item: FixedExpense) => boolean): FixedExpense | undefined {
  const name = plain(merchant);
  return fixed.find((item) => {
    if (collects(item)) return false;
    const key = plain(item.name);
    const words = [...(FIXED_ALIASES[key] ?? []), ...(FIXED_ALIASES[item.id] ?? []), ...key.split(/[^a-z0-9]+/).filter((word) => word.length >= 4)];
    return words.some((word) => name.includes(word));
  });
}
