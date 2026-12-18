"use client";

import { useActionState, useState } from "react";
import { saveGoal, type FormState } from "@/app/actions";
import { WEEKDAYS, isISODate } from "@/lib/dates";
import type { DayOff } from "@/lib/days-off";
import { chargesBetween, myAmount, type Expense } from "@/lib/expenses";
import { formatMoney, formatUnitsLong } from "@/lib/format";
import { GOAL_COLORS, MON_TO_FRI, planGoal, type Goal, type GoalColor, type GoalKind } from "@/lib/plan";

export interface GoalDefaults {
  startDate?: string;
  dueDate?: string;
  color: GoalColor;
}

interface Props {
  goal?: Goal;
  defaults: GoalDefaults;
  /** Offered as the amount to earn: the charges between the goal's start and due date. */
  expenses: Expense[];
  /** Days off leave the preview's working days, as they leave the plan's. */
  daysOff: DayOff[];
  today: string;
  onDone: () => void;
  onCancel: () => void;
}

export function GoalForm({ goal, defaults, expenses, daysOff, today, onDone, onCancel }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await saveGoal(prev, form);
    if (result.ok) onDone();
    return result;
  }, {});
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? "money");
  const [rate, setRate] = useState(goal?.rate?.toString() ?? "");
  const [target, setTarget] = useState(goal?.target.toString() ?? "");
  const [currency, setCurrency] = useState(goal?.currency ?? "$");
  const [unit, setUnit] = useState(goal?.kind === "task" ? goal.unit : "");
  const [startDate, setStartDate] = useState(goal?.startDate ?? defaults.startDate ?? today);
  const [dueDate, setDueDate] = useState(goal?.dueDate ?? defaults.dueDate ?? "");
  const [workDays, setWorkDays] = useState(goal?.workDays ?? MON_TO_FRI);

  const preview = previewText({ kind, rate, target, currency, unit, startDate, dueDate, workDays, today, daysOff });
  const expensesDue =
    isISODate(startDate) && isISODate(dueDate) && dueDate >= startDate
      ? chargesBetween(
          expenses.filter((e) => e.currency === (currency || "$")),
          startDate,
          dueDate,
        ).reduce((sum, c) => sum + myAmount(c.expense), 0)
      : 0;

  return (
    <form action={action} className="form">
      {goal && <input type="hidden" name="id" value={goal.id} />}

      <fieldset className="field">
        <legend>what kind of goal</legend>
        <div className="segmented">
          <label>
            <input
              type="radio"
              name="kind"
              value="money"
              checked={kind === "money"}
              onChange={() => setKind("money")}
            />
            <span>paid hours toward an amount</span>
          </label>
          <label>
            <input type="radio" name="kind" value="task" checked={kind === "task"} onChange={() => setKind("task")} />
            <span>tasks by a date</span>
          </label>
        </div>
      </fieldset>

      <label className="field">
        <span>name</span>
        <input
          name="name"
          required
          maxLength={80}
          autoFocus
          defaultValue={goal?.name}
          placeholder={kind === "money" ? "Freelance work" : "Calculus problem set"}
        />
      </label>

      {kind === "money" ? (
        <div className="field-row">
          <label className="field">
            <span>pay per hour</span>
            <input
              name="rate"
              inputMode="decimal"
              required
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              placeholder="13.20"
            />
          </label>
          <label className="field">
            <span>amount you need</span>
            <input
              name="target"
              inputMode="decimal"
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="1800"
            />
          </label>
          <label className="field field--narrow">
            <span>currency</span>
            <input name="currency" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value)} />
          </label>
        </div>
      ) : (
        <div className="field-row">
          <label className="field">
            <span>how many</span>
            <input
              name="target"
              inputMode="decimal"
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="10"
            />
          </label>
          <label className="field">
            <span>of what</span>
            <input
              name="unit"
              maxLength={24}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="problems"
            />
          </label>
        </div>
      )}

      <div className="field-row">
        <label className="field">
          <span>start</span>
          <input
            type="date"
            name="startDate"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </label>
        <label className="field">
          <span>due</span>
          <input type="date" name="dueDate" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
      </div>

      {kind === "money" && expensesDue > 0 && (
        <p className="offer">
          Your expenses due between these dates come to{" "}
          <strong>{formatMoney({ currency: currency || "$" }, expensesDue)}</strong>.{" "}
          <button
            type="button"
            className="link-btn"
            onClick={() => setTarget((Math.round(expensesDue * 100) / 100).toString())}
          >
            use it as the amount
          </button>
        </p>
      )}

      <fieldset className="field">
        <legend>days you can work on it</legend>
        <div className="days">
          {WEEKDAYS.map((label, i) => (
            <label key={label}>
              <input
                type="checkbox"
                name="workDays"
                value={i}
                checked={(workDays & (1 << i)) !== 0}
                onChange={() => setWorkDays(workDays ^ (1 << i))}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>colour</legend>
        <div className="swatches">
          {GOAL_COLORS.map((color) => (
            <label key={color} className="swatch" data-color={color}>
              <input
                type="radio"
                name="color"
                value={color}
                defaultChecked={(goal?.color ?? defaults.color) === color}
                aria-label={color}
              />
              <span />
            </label>
          ))}
        </div>
      </fieldset>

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
          {pending ? "saving" : goal ? "save changes" : "add goal"}
        </button>
        <button type="button" className="btn btn--quiet" onClick={onCancel}>
          cancel
        </button>
      </div>
    </form>
  );
}

interface Draft {
  kind: GoalKind;
  rate: string;
  target: string;
  currency: string;
  unit: string;
  startDate: string;
  dueDate: string;
  workDays: number;
  today: string;
  daysOff: DayOff[];
}

/** The plan the form would make, before anything is logged. */
function previewText(d: Draft): string {
  const target = Number(d.target.replace(",", "."));
  const rate = Number(d.rate.replace(",", "."));
  if (!(target > 0) || (d.kind === "money" && !(rate > 0))) {
    return d.kind === "money"
      ? "Enter the pay and the amount to see the hours it takes."
      : "Enter how many to see what each day needs.";
  }
  if (!isISODate(d.startDate) || !isISODate(d.dueDate) || d.dueDate < d.startDate) {
    return "Pick a due date to see what each day needs.";
  }
  const goal: Goal = {
    id: 0,
    kind: d.kind,
    name: "",
    unit: d.unit || "tasks",
    rate: d.kind === "money" ? rate : null,
    currency: d.currency || "$",
    target,
    startDate: d.startDate,
    dueDate: d.dueDate,
    workDays: d.workDays,
    color: "violet",
    archived: false,
  };
  const plan = planGoal(goal, new Map(), d.today, d.daysOff);
  if (plan.perDay === null) return "No working day is left before the due date.";
  const total = formatUnitsLong(goal, plan.targetUnits, true);
  const days = `${plan.openDays} working ${plan.openDays === 1 ? "day" : "days"}`;
  const perDay = formatUnitsLong(goal, plan.perDay, true);
  return d.kind === "money"
    ? `${formatMoney(goal, target)} at ${formatMoney(goal, rate)}/h is ${total} of work. Over ${days} that is ${perDay} a day.`
    : `${total} over ${days} is ${perDay} a day.`;
}
