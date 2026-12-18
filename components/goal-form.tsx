"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveGoal, type FormState } from "@/app/actions";
import { WEEKDAYS, isISODate } from "@/lib/dates";
import { formatMoney, formatUnitsLong } from "@/lib/format";
import { MON_TO_FRI, planGoal, type Goal, type GoalKind } from "@/lib/plan";

interface Props {
  goal?: Goal;
  today: string;
}

export function GoalForm({ goal, today }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveGoal, {});
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? "money");
  const [rate, setRate] = useState(goal?.rate?.toString() ?? "");
  const [target, setTarget] = useState(goal?.target.toString() ?? "");
  const [currency, setCurrency] = useState(goal?.currency ?? "$");
  const [unit, setUnit] = useState(goal?.kind === "task" ? goal.unit : "");
  const [startDate, setStartDate] = useState(goal?.startDate ?? today);
  const [dueDate, setDueDate] = useState(goal?.dueDate ?? "");
  const [workDays, setWorkDays] = useState(goal?.workDays ?? MON_TO_FRI);

  const preview = previewText({ kind, rate, target, currency, unit, startDate, dueDate, workDays, today });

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
        <Link className="btn btn--quiet" href={goal ? "/goals" : "/"}>
          cancel
        </Link>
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
    archived: false,
  };
  const plan = planGoal(goal, new Map(), d.today);
  if (plan.perDay === null) return "No working day is left before the due date.";
  const total = formatUnitsLong(goal, plan.targetUnits, true);
  const days = `${plan.openDays} working ${plan.openDays === 1 ? "day" : "days"}`;
  const perDay = formatUnitsLong(goal, plan.perDay, true);
  return d.kind === "money"
    ? `${formatMoney(goal, target)} at ${formatMoney(goal, rate)}/h is ${total} of work. Over ${days} that is ${perDay} a day.`
    : `${total} over ${days} is ${perDay} a day.`;
}
