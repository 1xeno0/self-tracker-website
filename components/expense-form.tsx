"use client";

import { useActionState, useState } from "react";
import { saveExpense, type FormState } from "@/app/actions";
import { formatDay, isISODate } from "@/lib/dates";
import { CADENCES, monthlyAmount, nextCharge, type Cadence, type Expense, type ExpenseKind } from "@/lib/expenses";
import { formatMoney } from "@/lib/format";

interface Props {
  expense?: Expense;
  /** Prefilled first charge, e.g. the day that was right-clicked. */
  startDate?: string;
  today: string;
  onDone: () => void;
  onCancel: () => void;
}

const CADENCE_LABEL: Record<Cadence, string> = { monthly: "every month", yearly: "every year", weekly: "every week" };

export function ExpenseForm({ expense, startDate: initialStart, today, onDone, onCancel }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await saveExpense(prev, form);
    if (result.ok) onDone();
    return result;
  }, {});
  const [kind, setKind] = useState<ExpenseKind>(expense?.kind ?? "subscription");
  const [amount, setAmount] = useState(expense?.amount.toString() ?? "");
  const [currency, setCurrency] = useState(expense?.currency ?? "$");
  const [cadence, setCadence] = useState<Cadence>(expense?.cadence ?? "monthly");
  const [startDate, setStartDate] = useState(expense?.startDate ?? initialStart ?? today);

  const value = Number(amount.replace(",", "."));
  let preview = "Enter what it costs to see it per month and per year.";
  if (value > 0 && isISODate(startDate)) {
    const money = { currency: currency || "$" };
    const monthly = monthlyAmount({ amount: value, cadence });
    const next = nextCharge(
      { id: 0, kind, name: "", amount: value, currency, cadence, startDate, endDate: null, paused: false },
      today,
    );
    preview =
      `${formatMoney(money, monthly)} a month, ${formatMoney(money, monthly * 12)} a year.` +
      (next ? ` Next charge ${formatDay(next, { month: "short", day: "numeric" })}.` : "");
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

      <div className="field-row">
        <label className="field">
          <span>{expense ? "first charge" : "next charge"}</span>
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
      </div>
    </form>
  );
}
