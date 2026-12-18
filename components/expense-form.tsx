"use client";

import { useActionState, useState } from "react";
import { saveExpense, type FormState } from "@/app/actions";
import { addDays, formatDay, isISODate } from "@/lib/dates";
import {
  CADENCES,
  PAYMENT_METHODS,
  SHARES,
  chargesBetween,
  monthlyAmount,
  type Cadence,
  type Expense,
  type ExpenseKind,
  type PaymentMethod,
  type Share,
} from "@/lib/expenses";
import { formatMoney } from "@/lib/format";
import { closedReason } from "@/lib/holidays";

interface Props {
  expense?: Expense;
  /** Prefilled first charge, e.g. the day that was right-clicked. */
  startDate?: string;
  today: string;
  onDone: () => void;
  onCancel: () => void;
  /** Shown when editing: asks to delete this expense. */
  onDelete?: () => void;
  /** Shown when editing: pauses or resumes it (reachable on touch, where there is no right-click). */
  onTogglePause?: () => void;
}

const CADENCE_LABEL: Record<Cadence, string> = { monthly: "every month", yearly: "every year", weekly: "every week" };

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  card: "card",
  debit: "direct debit",
  order: "standing order or transfer",
};

export const SHARE_LABEL: Record<Share, string> = {
  mine: "I pay all",
  half: "split 50/50",
  others: "someone else pays",
};

const SHARE_RULE: Record<Share, string> = {
  mine: "The whole amount counts toward your monthly costs.",
  half: "You pay half: only your half counts toward your monthly costs and goals.",
  others:
    "Shown in the calendar so you know it happens, but it never counts toward your costs or goals.",
};

const METHOD_RULE: Record<PaymentMethod, string> = {
  card: "Charged on the billing date, weekends and holidays included; your bank books it a few business days later.",
  debit:
    "Lastschrift: when the due date is a weekend, a holiday, 24 December or Good Friday, the money leaves on the next bank business day.",
  order:
    "Dauerauftrag or Überweisung: a date on a weekend or bank holiday runs on the next bank business day. Never earlier.",
};

export function ExpenseForm({
  expense,
  startDate: initialStart,
  today,
  onDone,
  onCancel,
  onDelete,
  onTogglePause,
}: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await saveExpense(prev, form);
    if (result.ok) onDone();
    return result;
  }, {});
  const [kind, setKind] = useState<ExpenseKind>(expense?.kind ?? "subscription");
  const [amount, setAmount] = useState(expense?.amount.toString() ?? "");
  const [currency, setCurrency] = useState(expense?.currency ?? "$");
  const [cadence, setCadence] = useState<Cadence>(expense?.cadence ?? "monthly");
  // Subscriptions are usually paid by card, bills by direct debit, until you pick.
  const [chosenMethod, setChosenMethod] = useState<PaymentMethod | null>(expense?.method ?? null);
  const method = chosenMethod ?? (kind === "subscription" ? "card" : "debit");
  const [startDate, setStartDate] = useState(expense?.startDate ?? initialStart ?? today);
  const [share, setShare] = useState<Share>(expense?.share ?? "mine");

  const value = Number(amount.replace(",", "."));
  let preview = "Enter what it costs to see it per month and per year.";
  if (value > 0 && isISODate(startDate)) {
    const money = { currency: currency || "$" };
    const monthly = monthlyAmount({ amount: value, cadence, share });
    const draft: Expense = {
      id: 0,
      kind,
      name: "",
      amount: value,
      currency,
      cadence,
      method,
      share,
      startDate,
      endDate: null,
      paused: false,
    };
    const next = chargesBetween([draft], today, addDays(today, 731))[0];
    const short = (day: string) => formatDay(day, { weekday: "short", month: "short", day: "numeric" });
    if (share === "others") preview = "Someone else pays this, so it adds nothing to your costs.";
    else {
      preview = `${formatMoney(money, monthly)} a month, ${formatMoney(money, monthly * 12)} a year`;
      preview += share === "half" ? ` as your half of ${formatMoney(money, value)}.` : ".";
    }
    if (next) {
      preview +=
        next.day === next.due
          ? ` Next charge ${short(next.day)}.`
          : ` Next charge ${short(next.day)}: due ${short(next.due)}, moved for ${closedReason(next.due)}.`;
    }
  }

  return (
    <form action={action} className="form">
      {expense && <input type="hidden" name="id" value={expense.id} />}

      <fieldset className="field">
        <legend>what is it</legend>
        <div className="segmented">
          {(["subscription", "expense"] as const).map((k) => (
            <label key={k}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
              <span>{k === "subscription" ? "subscription" : "bill or expense"}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="field">
        <span>name</span>
        <input
          name="name"
          required
          maxLength={80}
          autoFocus
          defaultValue={expense?.name}
          placeholder={kind === "subscription" ? "Spotify" : "Rent"}
        />
      </label>

      <div className="field-row">
        <label className="field">
          <span>amount</span>
          <input
            name="amount"
            inputMode="decimal"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={kind === "subscription" ? "9.99" : "650"}
          />
        </label>
        <label className="field field--narrow">
          <span>currency</span>
          <input name="currency" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value)} />
        </label>
      </div>

      <fieldset className="field">
        <legend>repeats</legend>
        <div className="segmented">
          {CADENCES.map((c) => (
            <label key={c}>
              <input type="radio" name="cadence" value={c} checked={cadence === c} onChange={() => setCadence(c)} />
              <span>{CADENCE_LABEL[c]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>paid by</legend>
        <div className="segmented">
          {PAYMENT_METHODS.map((m) => (
            <label key={m}>
              <input
                type="radio"
                name="method"
                value={m}
                checked={method === m}
                onChange={() => setChosenMethod(m)}
              />
              <span>{METHOD_LABEL[m]}</span>
            </label>
          ))}
        </div>
        <p className="field__note">{METHOD_RULE[method]}</p>
      </fieldset>

      <fieldset className="field">
        <legend>who pays</legend>
        <div className="segmented">
          {SHARES.map((s) => (
            <label key={s}>
              <input type="radio" name="share" value={s} checked={share === s} onChange={() => setShare(s)} />
              <span>{SHARE_LABEL[s]}</span>
            </label>
          ))}
        </div>
        <p className="field__note">{SHARE_RULE[share]}</p>
      </fieldset>

      <div className="field-row">
        <label className="field">
          <span>{expense ? "first due date" : "next due date"}</span>
          <input
            type="date"
            name="startDate"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </label>
        <label className="field">
          <span>ends (optional)</span>
          <input type="date" name="endDate" defaultValue={expense?.endDate ?? ""} min={startDate} />
        </label>
      </div>

      <p className="preview" aria-live="polite">
        {preview}
      </p>

      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}

      <div className="form-actions">
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "saving" : expense ? "save changes" : kind === "subscription" ? "add subscription" : "add expense"}
        </button>
        <button type="button" className="btn btn--quiet" onClick={onCancel}>
          cancel
        </button>
        {expense && onTogglePause && (
          <button type="button" className="btn btn--quiet form-actions__end" onClick={onTogglePause}>
            {expense.paused ? "resume" : "pause"}
          </button>
        )}
        {expense && onDelete && (
          <button type="button" className="btn btn--quiet form-actions__delete" onClick={onDelete}>
            delete
          </button>
        )}
      </div>
    </form>
  );
}
