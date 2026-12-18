// Recurring expenses and subscriptions, and the days money actually leaves the
// account. Pure; shared by the server and the planner.
//
// When a due date is not a bank business day (see holidays.ts):
// - card: no shift. Merchants (Spotify, Netflix, Apple) charge on the billing date,
//   weekends included; only the booking on the account follows a few business days later.
// - direct debit (SEPA Core): settlement moves to the next TARGET day and the debit to
//   the next business day of the payer's bank (EPC SDD Core Rulebook § 4.3.2).
// - standing order or transfer: received on the next business day (ZaDiG 2018 § 72).
// Nothing ever moves earlier.
import { addDays, daysBetween, lastDayOfMonth } from "./dates";
import { nextBankDay } from "./holidays";

export type ExpenseKind = "expense" | "subscription";
export type Cadence = "weekly" | "monthly" | "yearly";
export type PaymentMethod = "card" | "debit" | "order";
/** Who pays it: all yours, split half and half, or someone else entirely. */
export type Share = "mine" | "half" | "others";

export const CADENCES: Cadence[] = ["monthly", "yearly", "weekly"];
export const PAYMENT_METHODS: PaymentMethod[] = ["card", "debit", "order"];
export const SHARES: Share[] = ["mine", "half", "others"];

const SHARE_FRACTION: Record<Share, number> = { mine: 1, half: 0.5, others: 0 };

/** The longest forward shift: Good Friday to the Tuesday after Easter. */
const MAX_SHIFT_DAYS = 7;

export interface Expense {
  id: number;
  kind: ExpenseKind;
  name: string;
  amount: number;
  currency: string;
  cadence: Cadence;
  method: PaymentMethod;
  share: Share;
  /** The first charge; later charges repeat from it. */
  startDate: string;
  /** No charges after this day; null runs forever. */
  endDate: string | null;
  paused: boolean;
}

export interface Charge {
  expense: Expense;
  /** The day the money leaves the account. */
  day: string;
  /** The billing or due date it was scheduled for; differs from `day` when moved. */
  due: string;
}

/** The day money leaves for a charge due on `due`. */
export function paymentDay(method: PaymentMethod, due: string): string {
  return method === "card" ? due : nextBankDay(due);
}

/** Your part of one charge: all of it, half, or nothing when someone else pays. */
export function myAmount(expense: Pick<Expense, "amount" | "share">): number {
  return expense.amount * SHARE_FRACTION[expense.share];
}

/** Your part spread over an average month. */
export function monthlyAmount(expense: Pick<Expense, "amount" | "cadence" | "share">): number {
  const mine = myAmount(expense);
  if (expense.cadence === "yearly") return mine / 12;
  if (expense.cadence === "weekly") return (mine * 52) / 12;
  return mine;
}

/** The charge in `month` (YYYY-MM) on the start date's day, moved to the month's last day when shorter. */
function dayInMonth(month: string, startDate: string): string {
  const last = lastDayOfMonth(month);
  return startDate.slice(8) > last.slice(8) ? last : `${month}-${startDate.slice(8)}`;
}

/** Every due date of `expense` from `from` to `to`, both included. */
function dueDates(expense: Expense, from: string, to: string): string[] {
  const start = expense.startDate > from ? expense.startDate : from;
  const end = expense.endDate && expense.endDate < to ? expense.endDate : to;
  if (start > end) return [];
  const dates: string[] = [];

  if (expense.cadence === "weekly") {
    const skip = Math.ceil(daysBetween(expense.startDate, start) / 7);
    for (let day = addDays(expense.startDate, skip * 7); day <= end; day = addDays(day, 7)) dates.push(day);
    return dates;
  }

  const step = expense.cadence === "yearly" ? 12 : 1;
  const first = monthIndex(expense.startDate);
  // Start at the last period before the range instead of walking every period since the first charge.
  const skipped = Math.max(0, Math.floor((monthIndex(start) - first) / step) - 1);
  for (let i = first + skipped * step; i <= monthIndex(end); i += step) {
    const day = dayInMonth(monthFromIndex(i), expense.startDate);
    if (day >= start && day <= end) dates.push(day);
  }
  return dates;
}

/**
 * Every charge of the unpaused expenses whose money leaves from `from` to `to`,
 * both included, in date order. A charge due shortly before `from` that moves
 * into the range is included; one due inside that moves past `to` is not.
 */
export function chargesBetween(expenses: Expense[], from: string, to: string): Charge[] {
  const charges: Charge[] = [];
  for (const expense of expenses) {
    if (expense.paused) continue;
    for (const due of dueDates(expense, addDays(from, -MAX_SHIFT_DAYS), to)) {
      const day = paymentDay(expense.method, due);
      if (day >= from && day <= to) charges.push({ expense, day, due });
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

/** A charge you marked paid, keyed by its due date (stable even when the bank moves the day). */
export interface Payment {
  expenseId: number;
  due: string;
}

export function paymentKey(expenseId: number, due: string): string {
  return `${expenseId}|${due}`;
}

export interface ExpenseStatus {
  /** The charge the paid tag is about: the oldest unpaid one already due, else one paid ahead, else the latest past one, else the next. */
  focus: Charge | null;
  focusPaid: boolean;
  /** The oldest unpaid charge, due or upcoming: what the list sorts by. */
  nextUnpaid: Charge | null;
}

/** Where an expense stands today given the charges marked paid (looks back a year at most). */
export function expenseStatus(expense: Expense, paid: Set<string>, today: string): ExpenseStatus {
  const yearAgo = addDays(today, -366);
  const charges = chargesBetween([expense], expense.startDate > yearAgo ? expense.startDate : yearAgo, addDays(today, 731));
  const isPaid = (c: Charge) => paid.has(paymentKey(expense.id, c.due));
  const nextUnpaid = charges.find((c) => !isPaid(c)) ?? null;
  let focus: Charge | null;
  if (nextUnpaid && nextUnpaid.day <= today) focus = nextUnpaid;
  else {
    const paidAhead = charges.find((c) => c.day > today && isPaid(c));
    const lastPast = charges.findLast((c) => c.day <= today);
    focus = paidAhead ?? lastPast ?? nextUnpaid;
  }
  return { focus, focusPaid: focus !== null && isPaid(focus), nextUnpaid };
}

/** Sums by currency, so mixed currencies never add up into one figure. */
export function totalsByCurrency(items: { currency: string; amount: number }[]): [string, number][] {
  const totals = new Map<string, number>();
  for (const { currency, amount } of items) totals.set(currency, (totals.get(currency) ?? 0) + amount);
  return [...totals];
}
