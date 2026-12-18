// Recurring expenses and subscriptions, and the days they charge. Pure; shared
// by the server and the planner.
import { addDays, daysBetween, lastDayOfMonth } from "./dates";

export type ExpenseKind = "expense" | "subscription";
export type Cadence = "weekly" | "monthly" | "yearly";

export const CADENCES: Cadence[] = ["monthly", "yearly", "weekly"];

export interface Expense {
  id: number;
  kind: ExpenseKind;
  name: string;
  amount: number;
  currency: string;
  cadence: Cadence;
  /** The first charge; later charges repeat from it. */
  startDate: string;
  /** No charges after this day; null runs forever. */
  endDate: string | null;
  paused: boolean;
}

export interface Charge {
  expense: Expense;
  day: string;
}

/** The expense spread over an average month. */
export function monthlyAmount(expense: Pick<Expense, "amount" | "cadence">): number {
  if (expense.cadence === "yearly") return expense.amount / 12;
  if (expense.cadence === "weekly") return (expense.amount * 52) / 12;
  return expense.amount;
}

/** The charge in `month` (YYYY-MM) on the start date's day, moved to the month's last day when shorter. */
function dayInMonth(month: string, startDate: string): string {
  const last = lastDayOfMonth(month);
  return startDate.slice(8) > last.slice(8) ? last : `${month}-${startDate.slice(8)}`;
}

/** Every charge of the unpaused expenses from `from` to `to`, both included, in date order. */
export function chargesBetween(expenses: Expense[], from: string, to: string): Charge[] {
  const charges: Charge[] = [];
  for (const expense of expenses) {
    if (expense.paused) continue;
    const start = expense.startDate > from ? expense.startDate : from;
    const end = expense.endDate && expense.endDate < to ? expense.endDate : to;
    if (start > end) continue;

    if (expense.cadence === "weekly") {
      const skip = Math.ceil(daysBetween(expense.startDate, start) / 7);
      for (let day = addDays(expense.startDate, skip * 7); day <= end; day = addDays(day, 7)) {
        charges.push({ expense, day });
      }
      continue;
    }

    const step = expense.cadence === "yearly" ? 12 : 1;
    const first = monthIndex(expense.startDate);
    // Start at the last period before the range instead of walking every period since the first charge.
    const skipped = Math.max(0, Math.floor((monthIndex(start) - first) / step) - 1);
    for (let i = first + skipped * step; i <= monthIndex(end); i += step) {
      const day = dayInMonth(monthFromIndex(i), expense.startDate);
      if (day >= start && day <= end) charges.push({ expense, day });
    }
  }
  return charges.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** Months since year 0 of a "YYYY-MM…" string. */
function monthIndex(date: string): number {
  return +date.slice(0, 4) * 12 + (+date.slice(5, 7) - 1);
}

function monthFromIndex(index: number): string {
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** The next charge on or after `today`, within two years. */
export function nextCharge(expense: Expense, today: string): string | null {
  return chargesBetween([expense], today, addDays(today, 731))[0]?.day ?? null;
}

/** Sums by currency, so mixed currencies never add up into one figure. */
export function totalsByCurrency(items: { currency: string; amount: number }[]): [string, number][] {
  const totals = new Map<string, number>();
  for (const { currency, amount } of items) totals.set(currency, (totals.get(currency) ?? 0) + amount);
  return [...totals];
}
