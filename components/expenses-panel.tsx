"use client";

import { formatDay, formatMonth } from "@/lib/dates";
import { monthlyAmount, myAmount, nextCharge, totalsByCurrency, type Cadence, type Expense } from "@/lib/expenses";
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
  /** Opens the expense's full view (its edit form). */
  onOpen: (expense: Expense) => void;
  onMenu: (expense: Expense, anchor: Anchor) => void;
}

export function ExpensesPanel({ expenses, today, dueThisMonth, earnedThisMonth, onNew, onOpen, onMenu }: Props) {
  // A one-time charge (ends on its due date) is in the calendar but not a monthly cost;
  // neither is one someone else pays.
  const active = expenses.filter((e) => !e.paused && e.endDate !== e.startDate && e.share !== "others");
  const monthly = totalsByCurrency(active.map((e) => ({ currency: e.currency, amount: monthlyAmount(e) })));
  const rows = expenses
    .map((expense) => ({ expense, next: expense.paused ? null : nextCharge(expense, today) }))
    .sort((a, b) => Number(a.expense.paused) - Number(b.expense.paused) || (a.next ?? "9").localeCompare(b.next ?? "9"));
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
          <ul className="expense-list expense-list--open">
            {rows.map(({ expense, next }) => (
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
                  title="Open"
                  onClick={() => onOpen(expense)}
                >
                  <span className="expense-list__main">
                    <span className="expense-list__name">{expense.name}</span>
                    <span className="expense-list__meta">
                      {expense.paused
                        ? "paused"
                        : next
                          ? `next ${formatDay(next, { month: "short", day: "numeric" })}`
                          : "ended"}
                      , {METHOD_LABEL[expense.method]}
                      {SHARE_META[expense.share]}
                    </span>
                  </span>
                  <span className="expense-list__amount">
                    {formatMoney(expense, expense.share === "half" ? myAmount(expense) : expense.amount)}
                    <span className="expense-list__per">
                      {expense.share === "half" ? `half, ${PER[expense.cadence]}` : PER[expense.cadence]}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`More for ${expense.name}`}
                  onClick={(e) => onMenu(expense, e.currentTarget.getBoundingClientRect())}
                >
                  <Icon name="more" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
