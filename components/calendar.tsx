"use client";

import { useEffect, useRef } from "react";
import { WEEKDAYS, eachDay, formatDay, weekdayIndex } from "@/lib/dates";
import { timeRange, type ClassSession } from "@/lib/courses";
import type { DayOff } from "@/lib/days-off";
import { myAmount, paymentKey, type Charge } from "@/lib/expenses";
import { dayNote, formatMoney, formatUnits } from "@/lib/format";
import { closedReason, holidayOn, type Holiday } from "@/lib/holidays";
import { dayState, type DayState, type GoalKind, type TrackedGoal } from "@/lib/plan";
import { uniDayOff, type UniDayOff } from "@/lib/uni";
import { EntryCell, type EntryValue } from "./entry-cell";
import { eventAnchor, type Anchor } from "./overlays";

const MAX_CHIPS = 4;
/** How long a finger rests on a day before it starts a selection. */
const LONG_PRESS_MS = 500;
/** A finger that moves farther than this is scrolling, not pressing. */
const LONG_PRESS_SLOP = 10;

export function dayLabel(day: string): string {
  return formatDay(day, { weekday: "long", month: "short", day: "numeric" });
}

/** "due Sat, Jan 2, moved for weekend" for a charge that does not leave on its due date. */
export function movedNote({ due, day }: Charge): string | null {
  if (due === day) return null;
  return `due ${formatDay(due, { weekday: "short", month: "short", day: "numeric" })}, moved for ${closedReason(due)}`;
}

/** "Christmas break (Weihnachtsferien), no lectures" for the tooltip and the screen reader. */
export function uniNote(off: UniDayOff): string {
  return `${off.name} (${off.nameDe}), no lectures at Uni Wien${off.estimated ? ", estimated" : ""}`;
}

/** "Day off, weekly" for the tooltip and the screen reader. */
export function dayOffNote(rule: DayOff): string {
  return rule.repeat === "once" ? "Day off" : `Day off, ${rule.repeat}`;
}

function DayOffLabel({ rule }: { rule: DayOff }) {
  return (
    <span className="day__off" data-repeat={rule.repeat} title={dayOffNote(rule)}>
      day off
    </span>
  );
}

/** The label in a day's corner: a holiday by name, else a Uni Wien day off on its first day or a Monday. */
function DayLabel({ day, holiday, off }: { day: string; holiday?: Holiday; off?: UniDayOff }) {
  if (holiday) {
    return (
      <span className="day__holiday" data-kind={holiday.kind} title={`${holiday.nameDe}: ${holiday.name}`}>
        {holiday.nameDe}
      </span>
    );
  }
  if (off && (off.start === day || weekdayIndex(day) === 0)) {
    return (
      <span className="day__holiday" data-kind="uni" title={uniNote(off)}>
        {off.nameDe}
      </span>
    );
  }
  return null;
}

function ClassChip({ session }: { session: ClassSession }) {
  return (
    <li
      className="chip chip--class"
      data-color={session.color}
      title={`${timeRange(session)}${session.type ? ` ${session.type}` : ""} ${session.title}${session.room ? `, ${session.room}` : ""}`}
    >
      <span className="chip__value">{session.start ?? "all day"}</span>
      <span className="chip__name">{session.title}</span>
    </li>
  );
}

/** "your half of €1,049" or "paid by someone else", or null when it is all yours. */
export function shareNote(expense: Charge["expense"]): string | null {
  if (expense.share === "half") return `your half of ${formatMoney(expense, expense.amount)}`;
  if (expense.share === "others") return "paid by someone else";
  return null;
}

function ChargeChip({ charge, paid }: { charge: Charge; paid: boolean }) {
  const moved = movedNote(charge);
  const share = shareNote(charge.expense);
  const title = [paid ? "paid" : null, share, moved].filter(Boolean).join("; ");
  // Someone else's charge shows its full amount, greyed; a split one shows your half.
  const shown = charge.expense.share === "others" ? charge.expense.amount : myAmount(charge.expense);
  return (
    <li
      className="chip chip--charge"
      data-moved={moved ? "" : undefined}
      data-share={charge.expense.share}
      data-paid={paid || undefined}
      title={title || undefined}
    >
      <span className="chip__value">{formatMoney(charge.expense, shown)}</span>
      <span className="chip__name">{charge.expense.name}</span>
    </li>
  );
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
    case "off":
      return "off";
    default:
      return null;
  }
}

/** A copy of `base` with every day from `a` to `b` (either order) added. */
function withRange(base: ReadonlySet<string>, a: string, b: string): Set<string> {
  const next = new Set(base);
  for (const day of a <= b ? eachDay(a, b) : eachDay(b, a)) next.add(day);
  return next;
}

interface GridProps {
  days: string[];
  today: string;
  tracked: TrackedGoal[];
  /** Expense charges keyed by day. */
  charges: Map<string, Charge[]>;
  /** Charges marked paid, as paymentKey(expenseId, due). */
  paid: Set<string>;
  /** Class sessions keyed by day, sorted by start. */
  classes: Map<string, ClassSession[]>;
  /** Days off keyed by day, each with the rule that makes it off. */
  daysOff: Map<string, DayOff>;
  onDayMenu: (day: string, anchor: Anchor) => void;
}

interface MonthProps extends GridProps {
  month: string;
  /** The day whose popover is open. */
  openDay: string | null;
  onOpenDay: (day: string, anchor: Anchor) => void;
  /** Days picked with Ctrl/Cmd-click, Shift-click, a drag or a long press. */
  selection: ReadonlySet<string>;
  onSelectionChange: (next: Set<string>) => void;
}

export function MonthGrid({
  days,
  month,
  today,
  tracked,
  charges,
  paid,
  classes,
  daysOff,
  openDay,
  onOpenDay,
  onDayMenu,
  selection,
  onSelectionChange,
}: MonthProps) {
  // Where Shift-click ranges start: the last day clicked or toggled.
  const anchorDay = useRef<string | null>(null);
  const drag = useRef<{ start: string; base: Set<string>; moved: boolean } | null>(null);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const pointerType = useRef("mouse");
  // A drag or a long press ends in a click that must not open the day.
  const swallowClick = useRef(false);

  useEffect(() => {
    function onUp() {
      if (drag.current?.moved) swallowClick.current = true;
      drag.current = null;
    }
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }

  useEffect(() => cancelPress, []);

  function toggle(day: string) {
    const next = new Set(selection);
    if (!next.delete(day)) next.add(day);
    anchorDay.current = day;
    onSelectionChange(next);
  }

  function extend(day: string) {
    const next = withRange(selection, anchorDay.current ?? day, day);
    anchorDay.current ??= day;
    onSelectionChange(next);
  }

  function activate(day: string, e: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>) {
    if (e.ctrlKey || e.metaKey) toggle(day);
    else if (e.shiftKey) extend(day);
    else if (pointerType.current === "touch" && selection.size > 0 && e.type === "click") toggle(day);
    else {
      anchorDay.current = day;
      onOpenDay(day, e.currentTarget.getBoundingClientRect());
    }
  }

  function onPointerDown(day: string, e: React.PointerEvent<HTMLElement>) {
    pointerType.current = e.pointerType;
    swallowClick.current = false;
    cancelPress();
    if (e.button !== 0) return;
    if (e.pointerType === "touch") {
      const timer = window.setTimeout(() => {
        press.current = null;
        swallowClick.current = true;
        navigator.vibrate?.(10);
        toggle(day);
      }, LONG_PRESS_MS);
      press.current = { timer, x: e.clientX, y: e.clientY };
      return;
    }
    // Shift-click extends; keep the browser from selecting text on the way.
    if (e.shiftKey) {
      e.preventDefault();
      return;
    }
    drag.current = { start: day, base: e.ctrlKey || e.metaKey ? new Set(selection) : new Set(), moved: false };
  }

  function onPointerEnter(day: string, e: React.PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || (e.buttons & 1) === 0 || (day === d.start && !d.moved)) return;
    d.moved = true;
    anchorDay.current = d.start;
    onSelectionChange(withRange(d.base, d.start, day));
  }

  function onPointerMove(e: React.PointerEvent<HTMLElement>) {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > LONG_PRESS_SLOP) cancelPress();
  }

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
        const dayCharges = charges.get(day) ?? [];
        const dayClasses = classes.get(day) ?? [];
        const holiday = holidayOn(day);
        const off = uniDayOff(day);
        const dayOff = daysOff.get(day);
        const selected = selection.has(day);
        // Classes first (they happen at a set time), then goals, then charges.
        const shownClasses = dayClasses.slice(0, MAX_CHIPS);
        const shownGoals = chips.slice(0, MAX_CHIPS - shownClasses.length);
        const shownCharges = dayCharges.slice(0, MAX_CHIPS - shownClasses.length - shownGoals.length);
        const hidden =
          dayClasses.length + chips.length + dayCharges.length - shownClasses.length - shownGoals.length - shownCharges.length;
        const notes = [
          selected ? "selected" : null,
          dayOff ? dayOffNote(dayOff) : null,
          holiday?.name,
          off && !holiday ? uniNote(off) : null,
          dayClasses.length ? `${dayClasses.length} ${dayClasses.length === 1 ? "class" : "classes"}` : null,
          logged ? `${logged} logged` : null,
          dayCharges.length ? `${dayCharges.length} charged` : null,
        ].filter(Boolean);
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
            aria-expanded={day === openDay}
            data-closed={closedReason(day) && holiday ? "" : undefined}
            data-uni-off={off ? "" : undefined}
            data-day-off={dayOff?.repeat}
            data-selected={selected || undefined}
            aria-label={[dayLabel(day), ...notes].join(", ")}
            onPointerDown={(e) => onPointerDown(day, e)}
            onPointerEnter={(e) => onPointerEnter(day, e)}
            onPointerMove={onPointerMove}
            onPointerUp={cancelPress}
            onPointerCancel={cancelPress}
            onClick={(e) => {
              if (swallowClick.current) {
                swallowClick.current = false;
                return;
              }
              activate(day, e);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                activate(day, e);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              // A long press on a touch screen selects instead of opening the menu.
              if (pointerType.current === "touch") return;
              onDayMenu(day, eventAnchor(e));
            }}
          >
            <span className="day__top">
              <span className="day__date">{formatDay(day, { day: "numeric" })}</span>
              {dayOff && <DayOffLabel rule={dayOff} />}
              <DayLabel day={day} holiday={holiday} off={off} />
            </span>
            <ul className="day__chips">
              {shownClasses.map((session) => (
                <ClassChip key={`c${session.courseId}:${session.start}:${session.title}`} session={session} />
              ))}
              {shownGoals.map(({ goal, state, text }) => (
                <li key={goal.id} className="chip" data-color={goal.color} data-state={state.kind}>
                  <span className="chip__value">{text}</span>
                  <span className="chip__name">{goal.name}</span>
                </li>
              ))}
              {shownCharges.map((charge) => (
                <ChargeChip
                  key={`e${charge.expense.id}:${charge.due}`}
                  charge={charge}
                  paid={paid.has(paymentKey(charge.expense.id, charge.due))}
                />
              ))}
              {hidden > 0 && <li className="day__more">{hidden} more</li>}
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
  charges,
  paid,
  classes,
  daysOff,
  onDayMenu,
  onSave,
}: GridProps & { onSave: (goalId: number, day: string, value: EntryValue) => void }) {
  return (
    <div className="week">
      {days.map((day) => {
        const holiday = holidayOn(day);
        const off = uniDayOff(day);
        const dayOff = daysOff.get(day);
        const dayClasses = classes.get(day) ?? [];
        return (
        <section
          key={day}
          className="week__day"
          data-today={day === today || undefined}
          data-uni-off={off ? "" : undefined}
          data-day-off={dayOff?.repeat}
          aria-label={dayOff ? `${dayLabel(day)}, ${dayOffNote(dayOff)}` : dayLabel(day)}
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
          {dayOff && <DayOffLabel rule={dayOff} />}
          {holiday && (
            <span className="day__holiday" data-kind={holiday.kind} title={holiday.name}>
              {holiday.nameDe}
            </span>
          )}
          {off && (!holiday || off.kind === "break") && (
            <span className="day__holiday" data-kind="uni" title={uniNote(off)}>
              {off.kind === "break" ? `${off.nameDe}, no lectures` : `${off.nameDe}`}
            </span>
          )}
          {dayClasses.length > 0 && (
            <ul className="week__classes" aria-label="Classes">
              {dayClasses.map((s) => (
                <li key={`${s.courseId}:${s.start}:${s.title}`} data-color={s.color}>
                  <span className="week__time">{timeRange(s)}</span>
                  <span className="week__class">
                    {s.type && <span className="course-list__type">{s.type}</span>}
                    {s.title}
                  </span>
                  {s.room && <span className="week__room">{s.room}</span>}
                </li>
              ))}
            </ul>
          )}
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
          {dayClasses.length === 0 && tracked.every((t) => day < t.goal.startDate || day > t.goal.dueDate) && (
            <span className="week__off">no goal runs this day</span>
          )}
          {(charges.get(day) ?? []).length > 0 && (
            <ul className="week__charges" aria-label="Charges">
              {(charges.get(day) ?? []).map((charge) => (
                <ChargeChip
                  key={`${charge.expense.id}:${charge.due}`}
                  charge={charge}
                  paid={paid.has(paymentKey(charge.expense.id, charge.due))}
                />
              ))}
            </ul>
          )}
        </section>
        );
      })}
    </div>
  );
}
