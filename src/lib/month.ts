/**
 * A month is saved as text in the "YYYY-MM" format, e.g. "2026-12".
 * This format sorts correctly as plain text: "2026-12" < "2027-01".
 */
export type Month = string;

const SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const LONG = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

function parts(month: Month): [number, number] {
  const [year, number] = month.split('-').map(Number);
  return [year, number];
}

function make(year: number, number: number): Month {
  return `${year}-${String(number).padStart(2, '0')}`;
}

/** The month a date is in. */
export function monthOf(date: Date): Month {
  return make(date.getFullYear(), date.getMonth() + 1);
}

/** The current month on the phone's clock. */
export function currentMonth(): Month {
  return monthOf(new Date());
}

/** Moves forward (or back, with a negative number) a number of months. */
export function addMonths(month: Month, count: number): Month {
  const [year, number] = parts(month);
  const index = year * 12 + (number - 1) + count;
  return make(Math.floor(index / 12), (index % 12) + 1);
}

/** How many months from "from" to "to" (0 when they are the same month). */
export function monthsApart(from: Month, to: Month): number {
  const [y1, m1] = parts(from);
  const [y2, m2] = parts(to);
  return (y2 * 12 + m2) - (y1 * 12 + m1);
}

/** Every month from "from" to "to", both included. */
export function monthRange(from: Month, to: Month): Month[] {
  const list: Month[] = [];
  for (let month = from; month <= to; month = addMonths(month, 1)) list.push(month);
  return list;
}

/** "dez/26" */
export function shortLabel(month: Month): string {
  const [year, number] = parts(month);
  return `${SHORT[number - 1]}/${String(year).slice(2)}`;
}

/** "dez" */
export function tinyLabel(month: Month): string {
  return SHORT[parts(month)[1] - 1];
}

/** "19/dez", from an ISO date. */
export function dayLabel(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate()}/${SHORT[date.getMonth()]}`;
}

/** "dezembro" */
export function monthName(month: Month): string {
  return LONG[parts(month)[1] - 1];
}

/** "Dezembro 2026" */
export function titleLabel(month: Month): string {
  const [year] = parts(month);
  const name = monthName(month);
  return `${name[0].toUpperCase()}${name.slice(1)} ${year}`;
}

/** "dezembro de 2026" */
export function longLabel(month: Month): string {
  return `${monthName(month)} de ${parts(month)[0]}`;
}
