"use client";

import { WEEKDAYS, formatDay } from "@/lib/dates";
import { dayNote, formatUnits } from "@/lib/format";
import { dayState, type DayState, type GoalKind, type TrackedGoal } from "@/lib/plan";
import { EntryCell, type EntryValue } from "./entry-cell";
import { eventAnchor, type Anchor } from "./overlays";

const MAX_CHIPS = 3;

export function dayLabel(day: string): string {
  return formatDay(day, { weekday: "long", month: "short", day: "numeric" });
}

function chipText(kind: GoalKind, state: DayState): string | null {
  switch (state.kind) {
    case "logged":
      return formatUnits({ kind }, state.amount);
    case "planned":
      return state.amount > 0 ? formatUnits({ kind }, state.amount, true) : null;
    case "none":
      return "none";
    case "missed":
      return "missed";
    default:
      return null;
  }
}

interface GridProps {
  days: string[];
  today: string;
  tracked: TrackedGoal[];
  onDayMenu: (day: string, anchor: Anchor) => void;
}

export function MonthGrid({
  days,
  month,
  today,
  tracked,
  selectedDay,
  onOpenDay,
  onDayMenu,
}: GridProps & { month: string; selectedDay: string | null; onOpenDay: (day: string, anchor: Anchor) => void }) {
  return (
    <div className="month" style={{ "--weeks": days.length / 7 } as React.CSSProperties}>
      {WEEKDAYS.map((d) => (
        <span key={d} className="month__weekday" aria-hidden="true">
          {d}
        </span>
      ))}
      {days.map((day) => {
        const chips = tracked.flatMap(({ goal, days: entries, plan }) => {
          const state = dayState(goal, plan, entries.get(day), day, today);
          const text = chipText(goal.kind, state);
          return text ? [{ goal, state, text }] : [];
        });
        const logged = chips.filter((c) => c.state.kind === "logged").length;
        return (
          <div
            key={day}
            role="button"
            tabIndex={0}
            className="day"
            data-outside={!day.startsWith(month) || undefined}
            data-today={day === today || undefined}
            data-past={day < today || undefined}
            aria-current={day === today ? "date" : undefined}
            aria-expanded={day === selectedDay}
            aria-label={`${dayLabel(day)}${logged ? `, ${logged} logged` : ""}`}
            onClick={(e) => onOpenDay(day, e.currentTarget.getBoundingClientRect())}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenDay(day, e.currentTarget.getBoundingClientRect());
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              onDayMenu(day, eventAnchor(e));
            }}
          >
            <span className="day__date">{formatDay(day, { day: "numeric" })}</span>
            <ul className="day__chips">
              {chips.slice(0, MAX_CHIPS).map(({ goal, state, text }) => (
                <li key={goal.id} className="chip" data-color={goal.color} data-state={state.kind}>
                  <span className="chip__value">{text}</span>
                  <span className="chip__name">{goal.name}</span>
                </li>
              ))}
              {chips.length > MAX_CHIPS && <li className="day__more">{chips.length - MAX_CHIPS} more</li>}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export function WeekGrid({
  days,
  today,
  tracked,
  onDayMenu,
  onSave,
}: GridProps & { onSave: (goalId: number, day: string, value: EntryValue) => void }) {
  return (
    <div className="week">
      {days.map((day) => (
        <section
          key={day}
          className="week__day"
          data-today={day === today || undefined}
          aria-label={dayLabel(day)}
          onContextMenu={(e) => {
            if ((e.target as HTMLElement).closest("input")) return;
            e.preventDefault();
            onDayMenu(day, eventAnchor(e));
          }}
        >
          <header className="week__head">
            <span className="week__weekday">{formatDay(day, { weekday: "short" }).toLowerCase()}</span>
            <span className="week__date">{formatDay(day, { day: "numeric" })}</span>
          </header>
          {tracked.map(({ goal, days: entries, plan }) => {
            const state = dayState(goal, plan, entries.get(day), day, today);
            if (state.kind === "outside") return null;
            return (
              <div key={goal.id} className="week__goal" data-color={goal.color}>
                <span className="week__name">{goal.name}</span>
                <EntryCell
                  kind={goal.kind}
                  state={state}
                  label={`${goal.name}, ${dayLabel(day)}`}
                  note={dayNote(goal, state)}
                  onSave={(value) => onSave(goal.id, day, value)}
                />
              </div>
            );
          })}
          {tracked.every((t) => day < t.goal.startDate || day > t.goal.dueDate) && (
            <span className="week__off">no goal runs this day</span>
          )}
        </section>
      ))}
    </div>
  );
}
