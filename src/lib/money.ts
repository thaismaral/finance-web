/**
 * Money is always kept in cents (whole numbers): R$ 12,90 is 1290.
 * Whole numbers never have rounding errors, unlike 0.1 + 0.2 in JavaScript.
 */

const MINUS = '−'; // the real minus sign, a bit longer than the hyphen
const SPACE = '\u00A0'; // a space that never breaks the line ("R$" stays with the number)

/** 123456 → "1.234,56" */
function digits(cents: number): string {
  const abs = Math.abs(Math.round(cents));
  const reais = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${reais},${String(abs % 100).padStart(2, '0')}`;
}

/**
 * 123456 → "R$ 1.234,56" and -4500 → "−R$ 45,00" (with a space that does not break).
 * With `sign`, positive values get a plus: "+R$ 20,00".
 */
export function formatMoney(cents: number, options: { sign?: boolean } = {}): string {
  const rounded = Math.round(cents);
  const prefix = rounded < 0 ? MINUS : options.sign && rounded > 0 ? '+' : '';
  return `${prefix}R$${SPACE}${digits(rounded)}`;
}

/** 25000 → "250,00" (what goes inside a text field). */
export function moneyForInput(cents: number): string {
  return digits(cents);
}

/**
 * Reads what you typed and gives cents, or null if it isn't a valid value.
 * Accepts "1.234,56", "1234,56", "1234.56", "12", "R$ 12,90".
 */
export function parseMoney(text: string): number | null {
  let clean = text.replace(/R\$/gi, '').replace(/\s/g, '');
  if (clean === '') return null;

  if (clean.includes(',')) {
    // Brazilian way: dots split thousands, the comma splits the cents.
    clean = clean.replace(/\./g, '').replace(',', '.');
  } else if (clean.includes('.')) {
    // Only dots. "1.234" (3 digits after the last dot) means thousands; "12.90" means cents.
    const groups = clean.split('.');
    const last = groups[groups.length - 1];
    if (groups.length > 2 || last.length === 3) clean = groups.join('');
  }

  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(parseFloat(clean) * 100);
}
