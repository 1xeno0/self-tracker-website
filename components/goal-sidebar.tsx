"use client";

import type { ReactNode } from "react";
import { formatDay } from "@/lib/dates";
import { dayNote, formatMoney, formatUnits, formatUnitsLong } from "@/lib/format";
import { dayState, isWorkDay, type Goal, type TrackedGoal } from "@/lib/plan";
import { dayLabel } from "./calendar";
import { EntryCell, type EntryValue } from "./entry-cell";
import { Icon } from "./icons";
import { eventAnchor, type Anchor } from "./overlays";

interface Props {
  today: string;
  tracked: TrackedGoal[];
  archived: Goal[];
  focusGoal: number | null;
  onFocus: (id: number | null) => void;
  onSave: (goalId: number, day: string, value: EntryValue) => void;
  onGoalMenu: (goal: Goal, anchor: Anchor) => void;
  onNew: () => void;
  /** Sections below the goals (expenses). */
  children?: ReactNode;
}

export function GoalSidebar({
  today,
  tracked,
  archived,
  focusGoal,
  onFocus,
  onSave,
  onGoalMenu,
  onNew,
  children,
}: Props) {
  return (
    <aside className="sidebar" aria-label="Goals">
      <header className="sidebar__head">
        <div>
          <h2>goals</h2>
          <p className="muted">{dayLabel(today)}</p>
        </div>
        <button type="button" className="btn btn--quiet btn--icon-text" onClick={onNew}>
          <Icon name="plus" />
          new goal
        </button>
      </header>

      {tracked.length === 0 ? (
        <div className="sidebar__empty">
          <p>
            Add what you are working toward: paid hours toward an amount, or tasks due by a date. Each day then shows
            what it needs.
          </p>
          <button type="button" className="btn btn--primary" onClick={onNew}>
            add your first goal
          </button>
        </div>
      ) : (
        <ul className="goals">
          {tracked.map((t) => (
            <GoalCard
              key={t.goal.id}
              tracked={t}
              today={today}
              focused={focusGoal === t.goal.id}
              dimmed={focusGoal !== null && focusGoal !== t.goal.id}
              onFocus={() => onFocus(focusGoal === t.goal.id ? null : t.goal.id)}
              onSave={onSave}
              onMenu={(anchor) => onGoalMenu(t.goal, anchor)}
            />
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <details className="archived">
          <summary>archived ({archived.length})</summary>
          <ul>
            {archived.map((goal) => (
              <li
                key={goal.id}
                data-color={goal.color}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onGoalMenu(goal, eventAnchor(e));
                }}
              >
                <span>{goal.name}</span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`More for ${goal.name}`}
                  onClick={(e) => onGoalMenu(goal, e.currentTarget.getBoundingClientRect())}
                >
                  <Icon name="more" />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {children}

      <p className="sidebar__hint">
        Right-click a day, a goal, a class or an expense for its options. Ctrl-click, Shift-click or drag across days
        to take several off at once. Press ? for shortcuts.
      </p>
    </aside>
  );
}

function GoalCard({
  tracked: { goal, days, plan },
  today,
  focused,
  dimmed,
  onFocus,
  onSave,
  onMenu,
}: {
  tracked: TrackedGoal;
  today: string;
  focused: boolean;
  dimmed: boolean;
  onFocus: () => void;
  onSave: Props["onSave"];
  onMenu: (anchor: Anchor) => void;
}) {
  const share = plan.targetUnits > 0 ? Math.min(1, plan.doneUnits / plan.targetUnits) : 1;
  const percent = Math.round(share * 100);
  const money = goal.kind === "money" && goal.rate ? goal.rate : null;
  const state = dayState(goal, plan, days.get(today), today, today);
  const due = formatDay(goal.dueDate, { month: "short", day: "numeric" });
  // Days off still ahead that would have been working days: the pace leaves them out.
  let offAhead = 0;
  for (const day of plan.daysOff.keys()) if (day >= today && isWorkDay(goal, day)) offAhead++;
  const offNote = offAhead > 0 ? `, ${offAhead} ${offAhead === 1 ? "day" : "days"} off` : "";

  let pace: string;
  if (plan.status === "done") pace = "Target reached.";
  else if (plan.status === "overdue") pace = `Was due ${due}; ${formatUnitsLong(goal, plan.remainingUnits, true)} still open.`;
  else if (plan.perDay === null) pace = `No working day left before ${due}.`;
  else
    pace = `${formatUnitsLong(goal, plan.perDay, true)} a day over ${plan.openDays} ${plan.openDays === 1 ? "day" : "days"}${offNote}, due ${due}.`;

  return (
    <li
      className="goal"
      data-color={goal.color}
      data-focused={focused || undefined}
      data-dimmed={dimmed || undefined}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest("input")) return;
        e.preventDefault();
        onMenu(eventAnchor(e));
      }}
    >
      <div className="goal__top">
        <button
          type="button"
          className="goal__name"
          aria-pressed={focused}
          title={focused ? "Show all goals in the calendar" : "Show only this goal in the calendar"}
          onClick={onFocus}
        >
          {goal.name}
        </button>
        <span className="status" data-status={plan.status}>
          {plan.status}
        </span>
        <button
          type="button"
          className="icon-btn"
          aria-label={`More for ${goal.name}`}
          onClick={(e) => onMenu(e.currentTarget.getBoundingClientRect())}
        >
          <Icon name="more" />
        </button>
      </div>

      <div className="goal__progress">
        <span
          className="goal__bar"
          role="progressbar"
          aria-label={`${goal.name} progress`}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          style={{ "--share": `${share * 100}%` } as React.CSSProperties}
        />
        <span className="goal__percent">{percent}%</span>
      </div>

      <p className="goal__numbers">
        {money ? (
          <>
            <strong>{formatMoney(goal, plan.doneUnits * money)}</strong> of {formatMoney(goal, goal.target)}
            <span className="muted">
              {" "}
              ({formatUnits(goal, plan.doneUnits)} of {formatUnits(goal, plan.targetUnits, true)})
            </span>
          </>
        ) : (
          <>
            <strong>{formatUnits(goal, plan.doneUnits)}</strong> of {formatUnitsLong(goal, plan.targetUnits)}
          </>
        )}
      </p>

      <div className="goal__today">
        <span className="goal__label">today</span>
        {state.kind === "outside" ? (
          <span className="muted">{today < goal.startDate ? `starts ${formatDay(goal.startDate, { month: "short", day: "numeric" })}` : "ended"}</span>
        ) : (
          <EntryCell
            kind={goal.kind}
            state={state}
            label={`${goal.name}, today`}
            note={dayNote(goal, state)}
            onSave={(value) => onSave(goal.id, today, value)}
          />
        )}
      </div>

      <p className="goal__pace">{pace}</p>
    </li>
  );
}
