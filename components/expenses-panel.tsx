"use client";

import { daysBetween, formatDay, formatMonth } from "@/lib/dates";
import {
  expenseStatus,
  monthlyAmount,
  myAmount,
  totalsByCurrency,
  type Cadence,
  type Expense,
  type ExpenseStatus,
} from "@/lib/expenses";
import { formatMoney } from "@/lib/format";
import { METHOD_LABEL } from "./expense-form";
import { Icon } from "./icons";
import { eventAnchor, type Anchor } from "./overlays";

const SHARE_META: Record<Expense["share"], string> = { mine: "", half: ", 50/50", others: ", paid by someone else" };

const PER: Record<Cadence, string> = { monthly: "a month", yearly: "a year", weekly: "a week" };

interface Props {
  expenses: Expense[];
  today: string;
  /** Charges due in today's month, by currency. */
  dueThisMonth: [string, number][];
  /** Money logged on paid goals in today's month, by currency. */
  earnedThisMonth: Map<string, number>;
  onNew: () => void;
  /** Charges marked paid, as paymentKey(expenseId, due). */
  paid: Set<string>;
  /** Opens the expense's full view (its edit form). */
  onOpen: (expense: Expense) => void;
  onMenu: (expense: Expense, anchor: Anchor) => void;
  onTogglePaid: (expense: Expense, due: string, paid: boolean) => void;
}

const short = (day: string) => formatDay(day, { month: "short", day: "numeric" });
const withWeekday = (day: string) => formatDay(day, { weekday: "short", month: "short", day: "numeric" });

type Urgency = "now" | "soon" | "week" | "later" | "none";

const GROUPS = [
  { key: "now", label: "due now" },
  { key: "week", label: "next 7 days" },
  { key: "month", label: "next 30 days" },
  { key: "later", label: "later" },
  { key: "rest", label: "paused or paid by others" },
] as const;

type GroupKey = (typeof GROUPS)[number]["key"];

interface Row {
  expense: Expense;
  status: ExpenseStatus;
  /** The date that needs paying next: an unpaid charge already due, else the next unpaid one. */
  deadline: string | null;
  /** Days from today to the deadline; negative when overdue. */
  days: number | null;
  group: GroupKey;
}

function toRow(expense: Expense, status: ExpenseStatus, today: string): Row {
  const { focus, focusPaid, nextUnpaid } = status;
  const deadline = focus && !focusPaid && focus.day <= today ? focus.day : (nextUnpaid?.day ?? null);
  const days = deadline === null ? null : daysBetween(today, deadline);
  let group: GroupKey;
  if (expense.paused || expense.share === "others" || days === null) group = "rest";
  else if (days <= 0) group = "now";
  else if (days <= 7) group = "week";
  else if (days <= 30) group = "month";
  else group = "later";
  return { expense, status, deadline, days, group };
}

/** "due today", "tomorrow", "in 7 days", "2 days overdue". */
function countdown(days: number): string {
  if (days < -1) return `${-days} days overdue`;
  if (days === -1) return "1 day overdue";
  if (days === 0) return "due today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

function urgency(days: number | null): Urgency {
  if (days === null) return "none";
  if (days <= 0) return "now";
  if (days <= 3) return "soon";
  if (days <= 7) return "week";
  return "later";
}

export function ExpensesPanel({
  expenses,
  today,
  dueThisMonth,
  earnedThisMonth,
  paid,
  onNew,
  onOpen,
  onMenu,
  onTogglePaid,
}: Props) {
  // A one-time charge (ends on its due date) is in the calendar but not a monthly cost;
  // neither is one someone else pays.
  const active = expenses.filter((e) => !e.paused && e.endDate !== e.startDate && e.share !== "others");
  const monthly = totalsByCurrency(active.map((e) => ({ currency: e.currency, amount: monthlyAmount(e) })));
  const rows = expenses
    .map((expense) => toRow(expense, expenseStatus(expense, paid, today), today))
    .sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
  const groups = GROUPS.map((g) => {
    const list = rows.filter((r) => r.group === g.key);
    // What leaves your account for each next charge: your half on a split, nothing when someone else pays.
    const totals = totalsByCurrency(list.map((r) => ({ currency: r.expense.currency, amount: myAmount(r.expense) })));
    return { ...g, rows: list, totals };
  }).filter((g) => g.rows.length > 0);
  const monthName = formatMonth(today.slice(0, 7)).split(" ")[0];

  return (
    <section className="expenses" aria-labelledby="expenses-head">
      <header className="sidebar__head">
        <div>
          <h2 id="expenses-head">expenses</h2>
          {monthly.length > 0 && (
            <p className="expenses__total">
              {monthly.map(([currency, amount]) => (
                <span key={currency}>
                  <strong>{formatMoney({ currency }, amount)}</strong> a month
                </span>
              ))}
            </p>
          )}
        </div>
        <button type="button" className="btn btn--quiet btn--icon-text" onClick={onNew}>
          <Icon name="plus" />
          add
        </button>
      </header>

      {expenses.length === 0 ? (
        <p className="sidebar__empty-line">
          Add rent, bills and subscriptions to see what each month costs and how much of it your work covers.
        </p>
      ) : (
        <>
          {dueThisMonth.map(([currency, due]) => {
            const earned = earnedThisMonth.get(currency) ?? 0;
            const share = due > 0 ? Math.min(1, earned / due) : 1;
            return (
              <div key={currency} className="coverage">
                <div className="goal__progress">
                  <span
                    className="goal__bar coverage__bar"
                    role="progressbar"
                    aria-label={`${monthName} expenses covered`}
                    aria-valuenow={Math.round(share * 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    style={{ "--share": `${share * 100}%` } as React.CSSProperties}
                  />
                  <span className="goal__percent">{Math.round(share * 100)}%</span>
                </div>
                <p className="goal__pace">
                  {formatMoney({ currency }, earned)} earned of {formatMoney({ currency }, due)} due in {monthName}.
                </p>
              </div>
            );
          })}
          {groups.map((g) => (
          <section key={g.key} className="expense-group" aria-label={g.label}>
          <h3 className="expense-group__head">
            <span>
              {g.label} <span className="expense-group__count">{g.rows.length}</span>
            </span>
            {g.key !== "rest" && (
              <span className="expense-group__total">
                {g.totals.map(([currency, amount]) => formatMoney({ currency }, amount)).join(" + ")}
              </span>
            )}
          </h3>
          <ul className="expense-list expense-list--open">
            {g.rows.map(({ expense, status, deadline, days }) => {
              const { focus, focusPaid } = status;
              const overdue = focus !== null && !focusPaid && focus.day <= today;
              // A charge marked paid before its day: say so, or the countdown seems to skip a month.
              const paidAhead = focus !== null && focusPaid && focus.day > today;
              return (
              <li
                key={expense.id}
                data-paused={expense.paused || expense.share === "others" || undefined}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onMenu(expense, eventAnchor(e));
                }}
              >
                <button
                  type="button"
                  className="expense-list__open"
                  title={`${METHOD_LABEL[expense.method]}. Click to open.`}
                  onClick={() => onOpen(expense)}
                >
                  <span className="expense-list__main">
                    <span className="expense-list__name">{expense.name}</span>
                    <span className="expense-list__when" data-urgency={g.key === "rest" ? "none" : urgency(days)}>
                      {expense.paused ? (
                        "paused"
                      ) : deadline === null || days === null ? (
                        "no more charges"
                      ) : (
                        <>
                          <strong>{countdown(days)}</strong>
                          {days !== 0 && (
                            <span className="expense-list__date" title={withWeekday(deadline)}>
                              {" "}
                              ({short(deadline)})
                            </span>
                          )}
                        </>
                      )}
                      {SHARE_META[expense.share]}
                      {paidAhead && <span className="expense-list__ahead">{short(focus.day)} paid ahead</span>}
                    </span>
                  </span>
                  <span className="expense-list__amount">
                    {formatMoney(expense, expense.share === "half" ? myAmount(expense) : expense.amount)}
                    <span className="expense-list__per">
                      {expense.share === "half" ? `half, ${PER[expense.cadence]}` : PER[expense.cadence]}
                    </span>
                  </span>
                </button>
                {focus && !expense.paused && expense.share !== "others" ? (
                  <button
                    type="button"
                    className="paid-tag"
                    aria-pressed={focusPaid}
                    data-overdue={overdue || undefined}
                    aria-label={`Paid: ${expense.name}, ${short(focus.due)} charge`}
                    title={
                      focusPaid
                        ? `The ${short(focus.due)} charge is paid. Click to undo.`
                        : `Mark the ${short(focus.due)} charge as paid`
                    }
                    onClick={() => onTogglePaid(expense, focus.due, !focusPaid)}
                  >
                    paid
                  </button>
                ) : (
                  <span className="paid-tag paid-tag--none" aria-hidden="true" />
                )}
              </li>
              );
            })}
          </ul>
          </section>
          ))}
        </>
      )}
    </section>
  );
}
