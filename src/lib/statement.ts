import { strFromU8, unzipSync } from 'fflate';

import { fixedForMerchant } from './bankParse';
import { collectsPurchases, isFixedCharge } from './budget';
import { canGatherPurchases, categoryList, fixedCategory, guessCategory, ruledCategory } from './categories';
import { monthForInvoice } from './invoice';
import { addMonths, type Month } from './month';
import { readPdfText, type PdfGlyph } from './pdfText';
import type { Card, FinanceData, FixedExpense, Plan, PlanCategory } from './types';

/**
 * Importar extrato: reads the bills the banks let you download and turns them into expenses.
 * - Itaú: "Fatura" spreadsheet (.xlsx), one per month, from the Itaú app.
 * - Nubank: "Nubank_2027-01-06.csv", one per month, from the Nubank app (the date in the name is the due day).
 * - Itaú account: the "Extrato conta corrente" PDF from the Itaú app (debit purchases and Pix).
 * Several files can be read at once: an installment that shows up in many bills ("Parcela 4 de 12",
 * "Parcela 5 de 12"...) becomes one expense with all its installments.
 */

export interface StatementLine {
  /** Day of the purchase (or of the charge), YYYY-MM-DD. */
  date: string;
  description: string;
  cents: number;
  /** For "Parcela 2 de 5": number 2 of 5. */
  installment?: { number: number; count: number };
  /** Account statements: the kind of line ("PIX ENVIADO", "COMPRA DÉBITO"...). */
  kind?: string;
}

export interface Statement {
  bank: 'itau' | 'nubank';
  /** The bill's name: the month it is due ("jan/27" is 2027-01). For an account statement, the last month in it. */
  invoice: Month;
  /** An account statement (not a card bill): each line counts in the month of its day. */
  account?: boolean;
  /** Whose account it is (Pix to yourself is moving money, not spending). */
  holder?: string;
  /** Account lines that are not expenses: money in, bill payments, Pix paid with the card... (kind of line by its key). */
  skipped?: Record<number, ImportStatus>;
  lines: StatementLine[];
  fileName: string;
  /**
   * The open Nubank bill writes the same day on every line (the day it was made), not the day of each charge.
   * Then the days are only used when no other bill has the real ones.
   */
  sameDay?: boolean;
}

// ---------- Reading the files ----------

const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const pad = (value: number) => String(value).padStart(2, '0');

/** Reads one downloaded file. Returns null when it is not a bill this app knows. */
export function readStatement(fileName: string, bytes: Uint8Array): Statement | null {
  if (strFromU8(bytes.subarray(0, 5)) === '%PDF-') {
    try {
      return readItauAccount(fileName, readPdfText(bytes));
    } catch {
      return null;
    }
  }
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // .xlsx files are zip files
  if (isZip) {
    const sheet = readXlsx(bytes);
    return sheet ? readItau(fileName, sheet) : null;
  }
  return readNubank(fileName, strFromU8(bytes));
}

/** Itaú's spreadsheet: the bill's month is in the sheet's name ("Fatura aberta - Janeiro 2027"). */
export function readItau(fileName: string, sheet: Sheet): Statement | null {
  const title = sheet.name.match(/fatura.*?-\s*([a-zç]+)\s+(\d{4})/i);
  if (!title) return null;
  const monthIndex = MONTHS.indexOf(plain(title[1]));
  if (monthIndex < 0) return null;
  const invoice = `${title[2]}-${pad(monthIndex + 1)}` as Month;

  const header = sheet.rows.findIndex((row) => row.some((cell) => plain(String(cell ?? '')) === 'lancamento'));
  if (header < 0) return null;
  const column = (name: string) => sheet.rows[header].findIndex((cell) => plain(String(cell ?? '')) === name);
  const [dateAt, nameAt, partAt, valueAt] = [column('data'), column('lancamento'), column('parcelamento'), column('valor')];

  const lines: StatementLine[] = [];
  for (const row of sheet.rows.slice(header + 1)) {
    const date = row[dateAt];
    const value = row[valueAt];
    if (typeof date !== 'number' || typeof value !== 'number') continue; // "Valor da fatura anterior", "Subtotal"...
    const part = String(row[partAt] ?? '').match(/(\d+)\s*de\s*(\d+)/i);
    lines.push({
      date: excelDate(date),
      description: String(row[nameAt] ?? '').trim(),
      cents: Math.round(value * 100),
      installment: part ? { number: Number(part[1]), count: Number(part[2]) } : undefined,
    });
  }
  return { bank: 'itau', invoice, lines, fileName };
}

/** Nubank's CSV: "date,title,amount", with "Parcela 5/12" (or "- 2/12") at the end of the title. */
export function readNubank(fileName: string, text: string): Statement | null {
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((row) => row.trim());
  if (!rows.length || plain(rows[0]).replace(/\s/g, '') !== 'date,title,amount') return null;
  const lines: StatementLine[] = [];
  for (const row of rows.slice(1)) {
    const cells = splitCsv(row);
    if (cells.length < 3) continue;
    const [date, title, amount] = cells;
    const cents = Math.round(Number(amount.replace(/\./g, '').replace(',', '.')) * 100);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(cents)) continue;
    const part = title.match(/\s-\s(?:parcela\s+)?(\d+)\/(\d+)\s*$/i);
    lines.push({
      date,
      description: (part ? title.slice(0, part.index) : title).trim(),
      cents,
      installment: part ? { number: Number(part[1]), count: Number(part[2]) } : undefined,
    });
  }
  // The name of the file has the due day ("Nubank_2027-01-06.csv"). Without it: the month after the last purchase.
  const named = fileName.match(/(\d{4})-(\d{2})-\d{2}/);
  const last = lines.map((line) => line.date).sort().at(-1);
  const invoice = named ? `${named[1]}-${named[2]}` as Month : last ? addMonths(last.slice(0, 7) as Month, 1) : undefined;
  if (!invoice) return null;
  const sameDay = lines.length > 1 && new Set(lines.map((line) => line.date)).size === 1;
  return { bank: 'nubank', invoice, lines, fileName, sameDay };
}

/**
 * Itaú's account statement (PDF). The table has the columns Data, Lançamentos, Descrição, Valor and Saldo;
 * a line can take two rows ("PAGAMENTO DE PIX QR / CODE"). Lines with only a balance are skipped.
 */
export function readItauAccount(fileName: string, glyphs: PdfGlyph[]): Statement | null {
  const rows = new Map<string, PdfGlyph[]>();
  for (const glyph of glyphs) {
    const key = `${glyph.page}|${Math.round(glyph.y)}`;
    rows.set(key, [...(rows.get(key) ?? []), glyph]);
  }
  const ordered = [...rows.values()]
    .map((row) => row.sort((a, b) => a.x - b.x))
    .sort((a, b) => a[0].page - b[0].page || a[0].y - b[0].y);
  const textOf = (row: PdfGlyph[]) => row.map((glyph) => glyph.text).join('');
  const all = ordered.map(textOf).join('\n');
  if (!/extrato conta corrente/i.test(plain(all))) return null;
  const holder = textOf(ordered[0] ?? []).trim();

  // Where each column starts, from the header row ("Data Lançamentos Descrição Valor (R$) Saldo (R$)").
  let columns: number[] | null = null;
  let current: { date: string; parts: string[][] } | null = null;
  const found: { date: string; type: string; description: string; value: string }[] = [];
  const finish = () => {
    if (current && current.parts[3].join('').trim()) {
      found.push({ date: current.date, type: current.parts[1].join(' '), description: current.parts[2].join(' '), value: current.parts[3].join('') });
    }
    current = null;
  };
  for (const row of ordered) {
    const text = textOf(row);
    const flat = plain(text);
    const squashed = flat.replace(/\s+/g, '');
    if (squashed.startsWith('data') && squashed.includes('lancamentos') && squashed.includes('saldo')) {
      // The place (x) of each letter, to find where each column's title starts.
      const places: number[] = [];
      for (const glyph of row) for (let k = 0; k < glyph.text.length; k += 1) places.push(glyph.x);
      const at = (word: string) => {
        const index = plain(text).indexOf(word);
        return index >= 0 ? places[index] : Infinity;
      };
      columns = [at('lancamentos'), at('descricao'), at('valor'), at('saldo')];
      finish();
      continue;
    }
    if (!columns) continue;
    const cells: string[] = ['', '', '', '', ''];
    for (const glyph of row) {
      const column = glyph.x < columns[0] - 4 ? 0 : glyph.x < columns[1] - 4 ? 1 : glyph.x < columns[2] - 20 ? 2 : glyph.x < columns[3] - 10 ? 3 : 4;
      cells[column] += glyph.text;
    }
    const date = cells[0].trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    // A new line of the table starts with a date; the rows under it without a date belong to it.
    if (date) {
      finish();
      current = { date: `${date[3]}-${date[2]}-${date[1]}`, parts: [[], [], [], [], []] };
    } else if (!current) {
      continue;
    }
    if (!date && cells.every((cell) => !cell.trim())) continue;
    cells.forEach((cell, index) => { if (index > 0 && cell.trim()) current!.parts[index].push(cell.trim()); });
    // Stop at the summary under the table.
    if (/posicao consolidada/.test(flat)) { finish(); break; }
  }
  finish();

  const lines: StatementLine[] = [];
  const skipped: Record<number, ImportStatus> = {};
  for (const item of found) {
    const cents = Math.round(Number(item.value.replace(/\./g, '').replace(',', '.')) * 100);
    if (Number.isNaN(cents)) continue;
    // Money going out is negative in the statement; expenses are kept positive, like on the bills.
    const type = plain(item.type);
    const description = item.description.replace(/\s+/g, ' ').trim();
    const line: StatementLine = { date: item.date, description: description || item.type, cents: -cents, kind: item.type.replace(/\s+/g, ' ').trim() };
    const index = lines.push(line) - 1;
    if (cents > 0) skipped[index] = 'income';
    else if (/pagamento de fatura/.test(type)) skipped[index] = 'payment';
    else if (/com cartao/.test(type)) skipped[index] = 'payment'; // a Pix paid with the credit card: it is on the card's bill
    else if (/pix enviado/.test(type) && holder && plain(description) === plain(holder)) skipped[index] = 'transfer';
  }
  // A Pix that came back ("PIX DEVOLVIDO") cancels the one that went out with the same value.
  lines.forEach((line, index) => {
    if (line.cents >= 0 || !/devolvid|estorn/.test(plain(line.kind ?? ''))) return;
    const back = lines.findIndex((other, at) => skipped[at] === undefined && other.cents === -line.cents && other.date <= line.date);
    if (back >= 0) skipped[back] = 'payment';
  });
  const last = lines.map((line) => line.date).sort().at(-1);
  if (!last) return null;
  // The account limit used at the start of each month: the negative balance that came from the month before
  // is money that month has to cover. The balance at the end of the statement is in its top ("Saldo em conta"),
  // and going back line by line gives the balance at the end of each month.
  const balanceText = all.match(/saldo em conta\s*r\$\s*(-?\s*[\d.]+,\d{2})/i)?.[1];
  const period = all.match(/(\d{2})\/(\d{2})\/(\d{4})\s*at[eé]\s*(\d{2})\/(\d{2})\/(\d{4})/i);
  if (balanceText && period) {
    const finalCents = Math.round(Number(balanceText.replace(/\s/g, '').replace(/\./g, '').replace(',', '.')) * 100);
    const start = `${period[3]}-${period[2]}-${period[1]}`;
    const months = [...new Set(lines.map((line) => line.date.slice(0, 7)))].sort() as Month[];
    for (const month of months) {
      const firstDay = `${month}-01`;
      if (firstDay <= start) continue; // the statement doesn't show the whole month before
      // Balance at the end of the month before = final balance minus everything from this month on.
      const after = lines.filter((line) => line.date >= firstDay).reduce((sum, line) => sum - line.cents, 0);
      const carried = finalCents - after;
      if (carried < 0) {
        const before = addMonths(month, -1);
        lines.push({ date: firstDay, description: `Saldo negativo de ${MONTH_SHORT[Number(before.slice(5)) - 1]}`, cents: -carried, kind: 'LIMITE DA CONTA' });
      }
    }
  }
  return { bank: 'itau', invoice: last.slice(0, 7) as Month, account: true, holder, lines, fileName, skipped };
}

function splitCsv(row: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (const char of row) {
    if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { cells.push(cell); cell = ''; }
    else cell += char;
  }
  cells.push(cell);
  return cells.map((each) => each.trim());
}

/** Excel keeps days as a number of days since 1900. */
function excelDate(serial: number): string {
  const date = new Date(Math.round((serial - 25569) * 86400000));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

// ---------- A small .xlsx reader (only what the bank files use) ----------

export interface Sheet {
  name: string;
  rows: (string | number | null)[][];
}

const decode = (text: string) => text
  .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
  .replace(/&#(\d+);/g, (_, number: string) => String.fromCodePoint(Number(number)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export function readXlsx(bytes: Uint8Array): Sheet | null {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    return null;
  }
  const text = (path: string) => (files[path] ? strFromU8(files[path]) : '');
  const sheetPath = Object.keys(files).filter((path) => /^xl\/worksheets\/sheet\d+\.xml$/.test(path)).sort()[0];
  if (!sheetPath) return null;
  const name = decode(text('xl/workbook.xml').match(/<sheet\b[^>]*\bname="([^"]*)"/)?.[1] ?? '');
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((item) => [...item[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((part) => decode(part[1])).join(''));

  const rows: (string | number | null)[][] = [];
  for (const row of text(sheetPath).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: (string | number | null)[] = [];
    for (const cell of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cell[1];
      const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1];
      if (!ref) continue;
      const index = [...ref].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
      const type = attrs.match(/\bt="([^"]*)"/)?.[1];
      const body = cell[2] ?? '';
      const value = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let parsed: string | number | null = null;
      if (type === 's' && value !== undefined) parsed = shared[Number(value)] ?? '';
      else if (type === 'inlineStr') parsed = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((part) => decode(part[1])).join('');
      else if (type === 'str' && value !== undefined) parsed = decode(value);
      else if (value !== undefined && value !== '') parsed = Number(value);
      cells[index] = parsed;
    }
    rows.push(Array.from(cells, (cell) => cell ?? null));
  }
  return { name, rows };
}

// ---------- Turning the lines into expenses ----------

/** Payment processors: the shop's name comes after the "*" ("PG *CONFECCOES MYLADY"). */
const PROCESSORS = ['pg', 'mp', 'pag', 'ebn', 'ec', 'sumup', 'pagseguro', 'paypal', 'iz', 'stone'];
/** Marketplaces: the name before the "*" is enough ("SHOPEE *SHPSTECNOLOGIA" is Shopee). */
const MARKETS: [string, string][] = [
  ['shopee', 'Shopee'], ['shein', 'Shein'], ['amazon', 'Amazon'], ['tiktok', 'TikTok Shop'], ['mercadolivre', 'Mercado Livre'],
  ['aliexpress', 'AliExpress'], ['kiwify', 'Kiwify'], ['anthropic', 'Claude'], ['transp colet', 'Transporte Coletivo'],
  ['wellhub', 'Wellhub'], ['uber', 'Uber'], ['ifood', 'iFood'],
];
/** City and country the Itaú file glues to the end of the name ("LG CAFECURITIBABRA"). */
const TAIL = /(sao paulo|curitiba|san francisco|rio de janeiro|vila olimpia|belo horizonte|porto alegre|florianopolis|barueri|osasco)?\s*(bra|usa|irl|gbr|nld|sgp|deu|fra|esp|can|chn)$/i;

const title = (text: string) => text.toLowerCase().replace(/(^|[\s(])(\p{L})/gu, (_, space: string, letter: string) => space + letter.toUpperCase());

/** A clean name for a line of the bill: "Shopee", "Lg Cafe", "Confeccoes Mylady"... */
export function statementName(description: string): string {
  const flat = plain(description);
  if (/renegocia/.test(flat)) return `Renegociação ${description.match(/\(([^)]*)\)/)?.[1] ?? ''}`.trim();
  const market = MARKETS.find(([word]) => flat.replace(/[^a-z ]/g, ' ').includes(word));
  if (market) return market[1];
  let name = description;
  const star = description.indexOf('*');
  if (star >= 0) {
    const before = plain(description.slice(0, star)).replace(/[^a-z]/g, '');
    name = PROCESSORS.includes(before) ? description.slice(star + 1) : description.slice(0, star);
  }
  name = name.replace(/^pix\s+/i, '').replace(TAIL, '').replace(TAIL, '').replace(/[*_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return title(name) || title(description);
}

export type ImportStatus = 'new' | 'exists' | 'fixed' | 'payment' | 'income' | 'transfer';

export interface ImportItem {
  key: string;
  plan: Plan;
  status: ImportStatus;
  /** For "fixed": the fixed cost it is. */
  fixedName?: string;
  fixedId?: string;
  /** The bill's line as the bank wrote it. */
  description: string;
  /** Agreements (a renegotiation in installments) come in as a fixed cost until the last installment. */
  asFixed?: FixedExpense;
}

/**
 * The expenses of the bills read. Each one says whether it is new, already in the app,
 * a fixed cost (Vivo, Wellhub...: already counted) or a payment of the bill itself.
 */
export function planImport(data: FinanceData, card: Card, statements: Statement[]): ImportItem[] {
  const found = new Map<string, ImportItem>();
  // Bills with the real days first, so their days are the ones kept.
  const ordered = [...statements].sort((a, b) => Number(!!a.sameDay) - Number(!!b.sameDay));
  for (const statement of ordered) {
    const billMonth = monthForInvoice(card, statement.invoice);
    // Two equal lines in the same bill (two bus fares on the same day) are two purchases:
    // each one gets its number (0, 1...), so neither is lost.
    const seen = new Map<string, number>();
    for (const [index, line] of statement.lines.entries()) {
      const budgetMonth = statement.account ? line.date.slice(0, 7) as Month : billMonth;
      const flat = plain(line.description);
      // The account limit costs: interest and IOF.
      const limitCost = statement.account && /juros|iof|limite da conta/.test(plain(`${line.kind ?? ''} ${line.description}`));
      const carried = statement.account && line.kind === 'LIMITE DA CONTA';
      const name = carried
        ? `Limite da conta (${line.description.replace(/^saldo negativo de /i, '')})`
        : limitCost
          ? (/juros/.test(plain(`${line.kind ?? ''} ${line.description}`)) ? 'Juros do limite da conta' : 'IOF do limite da conta')
          : statementName(line.description);
      const debt = limitCost || /renegocia|acordo|parcelamento de fatura/.test(flat);
      const count = line.installment?.count ?? 1;
      const number = line.installment?.number ?? 1;
      const first = addMonths(budgetMonth, -(number - 1));
      const base = `${card.id}|${plain(name)}|${line.cents}|${count}|${count > 1 ? first : line.date}`;
      const nth = seen.get(base) ?? 0;
      seen.set(base, nth + 1);
      // The same installment in another bill has the same key, so it joins the one already found.
      const key = `${base}|${nth}`;
      if (found.has(key)) {
        // The same installment seen in another bill: keep the earliest date.
        const item = found.get(key)!;
        const bought = purchaseDay(line, statement);
        if (!statement.sameDay && bought < (item.plan.createdAt ?? '')) item.plan = { ...item.plan, createdAt: bought };
        continue;
      }

      // Your rule ("sempre colocar") first, then the last category you gave that name, then a guess from the name.
      const category: PlanCategory = debt ? 'debt'
        : ruledCategory(data, name) ?? learnedCategory(data, name) ?? knownGuess(data, line.description) ?? 'other';
      const plan: Plan = {
        id: `imp-${hash(key)}`,
        name,
        cardId: card.id,
        kind: statement.account ? 'debit' : debt ? 'agreement' : 'credit',
        payments: Array.from({ length: count }, (_, index) => ({ month: addMonths(first, index), cents: line.cents })),
        category,
        createdAt: purchaseDay(line, statement),
      };
      // Food goes inside the fixed "Comida" (like the purchases of the widget).
      const envelope = category !== 'debt' && canGatherPurchases(category)
        ? data.fixed.find((item) => !collectsPurchases(item) && fixedCategory(item.icon) === category)
        : undefined;
      if (envelope && count === 1) plan.insideFixed = envelope.id;

      let status: ImportStatus = 'new';
      let fixedName: string | undefined;
      let fixedId: string | undefined;
      let asFixed: FixedExpense | undefined;
      if (debt && count > 1 && line.cents > 0 && !statement.account) {
        asFixed = {
          id: plan.id, name: `Acordo ${card.name}`, icon: 'calendar', cents: line.cents, varies: false, minCents: 0, maxCents: 0,
          from: first, until: addMonths(first, count - 1), cardId: card.id, payKind: 'credit', category: 'debt',
        };
        const same = data.fixed.find((item) => item.cardId === card.id && item.cents === line.cents && item.category === 'debt');
        if (same) { status = 'fixed'; fixedName = same.name; fixedId = same.id; }
      } else if (statement.skipped?.[index]) status = statement.skipped[index];
      else if (line.cents <= 0 || /^pagamento/.test(flat)) status = 'payment';
      else {
        // A small charge at the shop of a fixed cost (like R$ 1,00 at the gym) is a separate purchase, not the cost.
        const fixed = fixedForMerchant(line.description, data.fixed, collectsPurchases);
        if (fixed && isFixedCharge(fixed, line.cents, line.description)) { status = 'fixed'; fixedName = fixed.name; fixedId = fixed.id; }
        else if (alreadyIn(data, plan, nth)) status = 'exists';
      }
      found.set(key, { key, plan, status, fixedName, fixedId, description: line.description, ...(asFixed ? { asFixed } : {}) });
    }
  }
  return [...found.values()].sort((a, b) => (b.plan.createdAt ?? '').localeCompare(a.plan.createdAt ?? ''));
}

/**
 * Itaú shows the day of the purchase. Nubank shows the day of each charge, so for "Parcela 5/12"
 * the purchase was about 4 months before.
 */
function purchaseDay(line: StatementLine, statement: Statement): string {
  const number = line.installment?.number ?? 1;
  if (statement.bank !== 'nubank' || number === 1) return `${line.date}T12:00:00.000Z`;
  const back = addMonths(line.date.slice(0, 7) as Month, -(number - 1));
  return `${back}-${line.date.slice(8, 10)}T12:00:00.000Z`;
}

/** Already in the app: same card and value, and the same installments or the same day. */
/**
 * Already in the app: the same card, value and day (or, for installments, the same number of them from the same month).
 * Bills have the day but not the hour, so the name doesn't have to match (the notification may write it another way).
 * It counts: with one fare of that day in the app and two in the bill, the second one is new.
 */
function alreadyIn(data: FinanceData, plan: Plan, nth: number): boolean {
  if (data.plans.some((other) => other.id === plan.id)) return true;
  const day = localDay(plan.createdAt);
  const same = data.plans.filter((other) => {
    if (other.cardId !== plan.cardId || other.payments.length !== plan.payments.length) return false;
    if (other.payments[0]?.cents !== plan.payments[0].cents) return false;
    if (plan.payments.length > 1) return other.payments[0].month === plan.payments[0].month;
    return localDay(other.createdAt) === day;
  });
  return nth < same.length;
}

/** The day on the phone's clock (a purchase at 22h is still that day, even if in UTC it's the next one). */
function localDay(iso: string | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The category you gave the last expense with that name. */
function learnedCategory(data: FinanceData, name: string): PlanCategory | undefined {
  const same = data.plans.filter((plan) => plan.category && plain(plan.name) === plain(name));
  return same.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0]?.category;
}

/** A short code from the text, so reading the same bill again finds the same expense. */
function hash(text: string): string {
  let value = 5381;
  for (const char of text) value = ((value * 33) ^ char.charCodeAt(0)) >>> 0;
  return value.toString(36);
}

/** A guess from the name, if that category still exists (you may have deleted it). */
function knownGuess(data: FinanceData, description: string): string | undefined {
  const guess = guessCategory(description);
  return guess && categoryList(data).some((item) => item.id === guess) ? guess : undefined;
}

/**
 * The real value of each fixed cost per month in the bills read (Wellhub charged in parts adds up).
 * The import saves them, unless a notification already said the value of that month.
 */
export function fixedActuals(items: ImportItem[]): { id: string; month: Month; cents: number }[] {
  const sums = new Map<string, { id: string; month: Month; cents: number }>();
  for (const item of items) {
    if (item.status !== 'fixed' || !item.fixedId) continue;
    const month = item.plan.payments[0].month;
    const key = `${item.fixedId}|${month}`;
    const sum = sums.get(key) ?? { id: item.fixedId, month, cents: 0 };
    sum.cents += item.plan.payments[0].cents;
    sums.set(key, sum);
  }
  return [...sums.values()];
}
