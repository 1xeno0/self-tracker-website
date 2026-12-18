"use client";

import { useCallback, useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import { deleteExpense, deleteGoal, markDay, saveEntry, setArchived, setExpensePaused } from "@/app/actions";
import {
  addDays,
  addMonths,
  eachDay,
  formatDay,
  formatMonth,
  lastDayOfMonth,
  startOfWeek,
} from "@/lib/dates";
import { chargesBetween, totalsByCurrency, type Charge, type Expense } from "@/lib/expenses";
import { dayNote, formatMoney, formatUnits } from "@/lib/format";
import { GOAL_COLORS, dayState, trackGoals, type Entry, type Goal } from "@/lib/plan";
import { MonthGrid, WeekGrid, dayLabel, movedNote } from "./calendar";
import { holidayOn } from "@/lib/holidays";
import { EntryCell, type EntryValue } from "./entry-cell";
import { ExpenseForm } from "./expense-form";
import { ExpensesPanel } from "./expenses-panel";
import { GoalForm, type GoalDefaults } from "./goal-form";
import { GoalSidebar } from "./goal-sidebar";
import { Icon } from "./icons";
import { ContextMenu, Modal, Popover, type Anchor, type MenuItem } from "./overlays";

export type View = "month" | "week";

interface Props {
  goals: Goal[];
  entries: Entry[];
  expenses: Expense[];
  today: string;
  initialView: View;
  initialDay: string;
}

type Sheet =
  | { type: "goal"; goal?: Goal; defaults: GoalDefaults }
  | { type: "expense"; expense?: Expense; startDate?: string };

type Deletion = { type: "goal"; goal: Goal } | { type: "expense"; expense: Expense };

function chargesByDay(charges: Charge[]): Map<string, Charge[]> {
  const byDay = new Map<string, Charge[]>();
  for (const charge of charges) byDay.set(charge.day, [...(byDay.get(charge.day) ?? []), charge]);
  return byDay;
}

interface EntryChange {
  goalId: number;
  day: string;
  value: EntryValue;
}

function applyChanges(entries: Entry[], changes: EntryChange[]): Entry[] {
  let next = entries;
  for (const { goalId, day, value } of changes) {
    next = next.filter((e) => e.goalId !== goalId || e.day !== day);
    if (value !== null) {
      next.push({ goalId, day, amount: value === "none" ? null : value, skipped: value === "none" });
    }
  }
  return next;
}

function sheetTitle(sheet: Sheet | null): string {
  if (sheet?.type === "expense") return sheet.expense ? "edit expense" : "new expense";
  return sheet?.goal ? "edit goal" : "new goal";
}

const SHORTCUTS: [string, string][] = [
  ["t", "jump to today"],
  ["← →  or  j k", "previous or next month (week)"],
  ["m  /  w", "month or week view"],
  ["c", "create a goal"],
  ["e", "add an expense or subscription"],
  ["?", "show these shortcuts"],
];

export function Planner({ goals, entries, expenses, today, initialView, initialDay }: Props) {
  const [view, setView] = useState<View>(initialView);
  const [anchorDay, setAnchorDay] = useState(initialDay);
  const [focusGoal, setFocusGoal] = useState<number | null>(null);
  const [dayPopover, setDayPopover] = useState<{ day: string; anchor: Anchor } | null>(null);
  const [menu, setMenu] = useState<{ anchor: Anchor; items: MenuItem[]; label: string } | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Deletion | null>(null);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [, startTransition] = useTransition();
  const [optimisticEntries, addChanges] = useOptimistic(entries, applyChanges);

  const active = useMemo(() => goals.filter((g) => !g.archived), [goals]);
  const archived = useMemo(() => goals.filter((g) => g.archived), [goals]);
  const tracked = useMemo(() => trackGoals(active, optimisticEntries, today), [active, optimisticEntries, today]);
  const shown = focusGoal === null ? tracked : tracked.filter((t) => t.goal.id === focusGoal);

  const month = anchorDay.slice(0, 7);
  const days = useMemo(() => {
    if (view === "week") {
      const start = startOfWeek(anchorDay);
      return eachDay(start, addDays(start, 6));
    }
    const first = startOfWeek(`${month}-01`);
    return eachDay(first, addDays(startOfWeek(lastDayOfMonth(month)), 6));
  }, [view, anchorDay, month]);
  const charges = useMemo(
    () => chargesByDay(chargesBetween(expenses, days[0], days[days.length - 1])),
    [expenses, days],
  );

  // Keep the view in the URL so a reload or a shared link opens the same place.
  useEffect(() => {
    window.history.replaceState(null, "", `?view=${view}&d=${anchorDay}`);
  }, [view, anchorDay]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const run = useCallback(
    (changes: EntryChange[], action: () => Promise<void>) => {
      startTransition(async () => {
        addChanges(changes);
        try {
          await action();
        } catch {
          setToast({ message: "Not saved. Check your connection and try again." });
        }
      });
    },
    [addChanges],
  );

  const save = useCallback(
    (goalId: number, day: string, value: EntryValue) =>
      run([{ goalId, day, value }], () => saveEntry(goalId, day, value)),
    [run],
  );

  const step = useCallback(
    (direction: 1 | -1) =>
      setAnchorDay((d) => (view === "week" ? addDays(d, 7 * direction) : `${addMonths(d.slice(0, 7), direction)}-01`)),
    [view],
  );

  const newGoal = useCallback(
    (defaults: Partial<GoalDefaults> = {}) => {
      const used = new Set(active.map((g) => g.color));
      const color = GOAL_COLORS.find((c) => !used.has(c)) ?? GOAL_COLORS[active.length % GOAL_COLORS.length];
      setSheet({ type: "goal", defaults: { color, ...defaults } });
    },
    [active],
  );

  const anyOverlay = Boolean(dayPopover || menu || sheet || confirmDelete || shortcutsOpen);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (anyOverlay || e.metaKey || e.ctrlKey || e.altKey) return;
      if (target.closest("input, textarea, select, [contenteditable=true]")) return;
      const actions: Record<string, () => void> = {
        t: () => setAnchorDay(today),
        ArrowLeft: () => step(-1),
        k: () => step(-1),
        ArrowRight: () => step(1),
        j: () => step(1),
        m: () => setView("month"),
        w: () => setView("week"),
        c: () => newGoal(),
        e: () => setSheet({ type: "expense" }),
        "?": () => setShortcutsOpen(true),
      };
      const act = actions[e.key];
      if (!act) return;
      e.preventDefault();
      act();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [anyOverlay, newGoal, step, today]);

  function openDay(day: string, anchor: Anchor) {
    setMenu(null);
    setDayPopover({ day, anchor });
  }

  function dayMenu(day: string, anchor: Anchor) {
    const running = active.filter((g) => day >= g.startDate && day <= g.dueDate);
    const hasEntries = optimisticEntries.some((e) => e.day === day && running.some((g) => g.id === e.goalId));
    const short = formatDay(day, { month: "short", day: "numeric" });
    const ids = running.map((g) => g.id);
    const items: MenuItem[] = [
      { label: "log this day", onSelect: () => openDay(day, anchor) },
      hasEntries
        ? {
            label: "clear this day",
            onSelect: () => run(ids.map((goalId) => ({ goalId, day, value: null })), () => markDay(day, ids, null)),
          }
        : {
            label: "mark as a day off",
            onSelect: () =>
              run(ids.map((goalId) => ({ goalId, day, value: "none" })), () => markDay(day, ids, "none")),
          },
      "separator",
      { label: `new goal starting ${short}`, onSelect: () => newGoal({ startDate: day }) },
      { label: `new goal due ${short}`, onSelect: () => newGoal({ dueDate: day }) },
      { label: `add expense charged ${short}`, onSelect: () => setSheet({ type: "expense", startDate: day }) },
      "separator",
      view === "month"
        ? { label: "open this week", onSelect: () => (setView("week"), setAnchorDay(day)) }
        : { label: "open this month", onSelect: () => (setView("month"), setAnchorDay(day)) },
    ];
    if (running.length === 0) items.splice(0, 2);
    setDayPopover(null);
    setMenu({ anchor, items, label: dayLabel(day) });
  }

  function archive(goal: Goal, value: boolean) {
    if (focusGoal === goal.id) setFocusGoal(null);
    startTransition(async () => {
      await setArchived(goal.id, value);
      setToast({
        message: value ? `Archived ${goal.name}.` : `Restored ${goal.name}.`,
        undo: () => startTransition(() => setArchived(goal.id, !value)),
      });
    });
  }

  function goalMenu(goal: Goal, anchor: Anchor) {
    const items: MenuItem[] = goal.archived
      ? [
          { label: "restore", onSelect: () => archive(goal, false) },
          { label: "edit goal", onSelect: () => setSheet({ type: "goal", goal, defaults: { color: goal.color } }) },
          "separator",
          { label: "delete", danger: true, onSelect: () => setConfirmDelete({ type: "goal", goal }) },
        ]
      : [
          { label: "log today", onSelect: () => openDay(today, anchor) },
          { label: "edit goal", onSelect: () => setSheet({ type: "goal", goal, defaults: { color: goal.color } }) },
          {
            label: focusGoal === goal.id ? "show all goals" : "show only this goal",
            onSelect: () => setFocusGoal(focusGoal === goal.id ? null : goal.id),
          },
          "separator",
          { label: "archive", onSelect: () => archive(goal, true) },
          { label: "delete", danger: true, onSelect: () => setConfirmDelete({ type: "goal", goal }) },
        ];
    setDayPopover(null);
    setMenu({ anchor, items, label: goal.name });
  }

  function expenseMenu(expense: Expense, anchor: Anchor) {
    const items: MenuItem[] = [
      { label: "edit", onSelect: () => setSheet({ type: "expense", expense }) },
      {
        label: expense.paused ? "resume" : "pause",
        onSelect: () =>
          startTransition(async () => {
            await setExpensePaused(expense.id, !expense.paused);
            setToast({ message: expense.paused ? `Resumed ${expense.name}.` : `Paused ${expense.name}.` });
          }),
      },
      "separator",
      { label: "delete", danger: true, onSelect: () => setConfirmDelete({ type: "expense", expense }) },
    ];
    setDayPopover(null);
    setMenu({ anchor, items, label: expense.name });
  }

  // Figures for the visible days.
  const stats = useMemo(() => {
    const inView = new Set(days.filter((d) => view === "week" || d.startsWith(month)));
    let hours = 0;
    const earned = new Map<string, number>();
    const loggedDays = new Set<string>();
    for (const { goal, days: entries } of tracked) {
      for (const entry of entries.values()) {
        if (!inView.has(entry.day) || entry.amount === null) continue;
        loggedDays.add(entry.day);
        if (goal.kind === "money") {
          hours += entry.amount;
          earned.set(goal.currency, (earned.get(goal.currency) ?? 0) + entry.amount * (goal.rate ?? 0));
        }
      }
    }
    const due = totalsByCurrency(
      [...charges.values()].flat().flatMap((c) => (inView.has(c.day) ? [{ currency: c.expense.currency, amount: c.expense.amount }] : [])),
    );
    return { hours, earned: [...earned], loggedDays: loggedDays.size, due };
  }, [days, view, month, tracked, charges]);

  // This calendar month, whatever is on screen: what is due and what logged work earned.
  const thisMonth = useMemo(() => {
    const m = today.slice(0, 7);
    const due = totalsByCurrency(
      chargesBetween(expenses, `${m}-01`, lastDayOfMonth(m)).map((c) => ({
        currency: c.expense.currency,
        amount: c.expense.amount,
      })),
    );
    const earned = new Map<string, number>();
    for (const { goal, days: entries } of tracked) {
      if (goal.kind !== "money") continue;
      for (const entry of entries.values()) {
        if (!entry.day.startsWith(m) || entry.amount === null) continue;
        earned.set(goal.currency, (earned.get(goal.currency) ?? 0) + entry.amount * (goal.rate ?? 0));
      }
    }
    return { due, earned };
  }, [today, expenses, tracked]);

  const title =
    view === "month"
      ? formatMonth(month).toLowerCase()
      : `${formatDay(days[0], { month: "short", day: "numeric" })} to ${formatDay(days[6], { month: "short", day: "numeric" })}`.toLowerCase();
  const showsToday = days.includes(today) && (view === "week" || today.startsWith(month));
  const popoverGoals = dayPopover
    ? tracked.filter((t) => dayState(t.goal, t.plan, undefined, dayPopover.day, today).kind !== "outside")
    : [];

  return (
    <div className="planner">
      <GoalSidebar
        today={today}
        tracked={tracked}
        archived={archived}
        focusGoal={focusGoal}
        onFocus={setFocusGoal}
        onSave={save}
        onGoalMenu={goalMenu}
        onNew={() => newGoal()}
      >
        <ExpensesPanel
          expenses={expenses}
          today={today}
          dueThisMonth={thisMonth.due}
          earnedThisMonth={thisMonth.earned}
          onNew={() => setSheet({ type: "expense" })}
          onMenu={expenseMenu}
        />
      </GoalSidebar>

      <section className="board" aria-label="Calendar">
        <header className="board__head">
          <div className="board__title">
            <h1>{title}</h1>
            <dl className="figures">
              <div>
                <dt>paid hours logged</dt>
                <dd>{formatUnits({ kind: "money" }, stats.hours)}</dd>
              </div>
              {stats.earned.map(([currency, amount]) => (
                <div key={currency}>
                  <dt>earned</dt>
                  <dd>{formatMoney({ currency }, amount)}</dd>
                </div>
              ))}
              {stats.due.map(([currency, amount]) => (
                <div key={`due-${currency}`}>
                  <dt>expenses due</dt>
                  <dd>{formatMoney({ currency }, amount)}</dd>
                </div>
              ))}
              <div>
                <dt>{stats.loggedDays === 1 ? "day logged" : "days logged"}</dt>
                <dd>{stats.loggedDays}</dd>
              </div>
            </dl>
          </div>
          <div className="board__tools">
            <div className="pager">
              <button type="button" className="icon-btn icon-btn--ring" aria-label={`Previous ${view}`} onClick={() => step(-1)}>
                <Icon name="left" />
              </button>
              <button
                type="button"
                className="btn btn--quiet"
                disabled={showsToday}
                onClick={() => setAnchorDay(today)}
              >
                today
              </button>
              <button type="button" className="icon-btn icon-btn--ring" aria-label={`Next ${view}`} onClick={() => step(1)}>
                <Icon name="right" />
              </button>
            </div>
            <div className="toggle" role="group" aria-label="View">
              {(["month", "week"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                  {v}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn--primary btn--icon-text" onClick={() => newGoal()}>
              <Icon name="plus" />
              new goal
            </button>
          </div>
        </header>

        {focusGoal !== null && (
          <p className="focus-note">
            Showing only {shown[0]?.goal.name}.{" "}
            <button type="button" className="link-btn" onClick={() => setFocusGoal(null)}>
              show all goals
            </button>
          </p>
        )}

        {view === "month" ? (
          <MonthGrid
            days={days}
            month={month}
            today={today}
            tracked={shown}
            charges={charges}
            selectedDay={dayPopover?.day ?? null}
            onOpenDay={openDay}
            onDayMenu={dayMenu}
          />
        ) : (
          <WeekGrid
            days={days}
            today={today}
            tracked={shown}
            charges={charges}
            onDayMenu={dayMenu}
            onSave={save}
          />
        )}
      </section>

      {dayPopover && (
        <Popover anchor={dayPopover.anchor} label={dayLabel(dayPopover.day)} onClose={() => setDayPopover(null)}>
          <header className="popover__head">
            <h2>
              {dayPopover.day === today ? "today, " : ""}
              {dayLabel(dayPopover.day).toLowerCase()}
              {holidayOn(dayPopover.day) && (
                <span className="popover__holiday">
                  {holidayOn(dayPopover.day)?.nameDe}: {holidayOn(dayPopover.day)?.name}
                </span>
              )}
            </h2>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => setDayPopover(null)}>
              <Icon name="close" />
            </button>
          </header>
          {popoverGoals.length === 0 ? (
            <p className="muted">No goal runs on this day.</p>
          ) : (
            <ul className="popover__goals">
              {popoverGoals.map(({ goal, days: entries, plan }, i) => {
                const state = dayState(goal, plan, entries.get(dayPopover.day), dayPopover.day, today);
                return (
                  <li key={goal.id} data-color={goal.color}>
                    <span className="popover__name">{goal.name}</span>
                    <EntryCell
                      key={dayPopover.day}
                      kind={goal.kind}
                      state={state}
                      label={`${goal.name}, ${dayLabel(dayPopover.day)}`}
                      note={dayNote(goal, state)}
                      autoFocus={i === 0}
                      onSave={(value) => save(goal.id, dayPopover.day, value)}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {(charges.get(dayPopover.day) ?? []).length > 0 && (
            <ul className="popover__charges" aria-label="Charges">
              {(charges.get(dayPopover.day) ?? []).map((charge) => {
                const detail =
                  movedNote(charge) ?? (charge.expense.method === "card" ? "card, books a few business days later" : null);
                return (
                  <li key={`${charge.expense.id}:${charge.due}`}>
                    <span>
                      {charge.expense.name}
                      {detail && <span className="popover__detail">{detail}</span>}
                    </span>
                    <span className="num">{formatMoney(charge.expense, charge.expense.amount)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <footer className="popover__foot">
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                const day = dayPopover.day;
                setDayPopover(null);
                newGoal({ startDate: day });
              }}
            >
              new goal from this day
            </button>
          </footer>
        </Popover>
      )}

      {menu && <ContextMenu anchor={menu.anchor} items={menu.items} label={menu.label} onClose={() => setMenu(null)} />}

      <Modal open={sheet !== null} onClose={() => setSheet(null)} label={sheetTitle(sheet)} className="sheet">
        {sheet && (
          <>
            <header className="sheet__head">
              <h2>{sheetTitle(sheet)}</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setSheet(null)}>
                <Icon name="close" />
              </button>
            </header>
            {sheet.type === "goal" ? (
              <GoalForm
                goal={sheet.goal}
                defaults={sheet.defaults}
                expenses={expenses}
                today={today}
                onDone={() => setSheet(null)}
                onCancel={() => setSheet(null)}
              />
            ) : (
              <ExpenseForm
                expense={sheet.expense}
                startDate={sheet.startDate}
                today={today}
                onDone={() => setSheet(null)}
                onCancel={() => setSheet(null)}
              />
            )}
          </>
        )}
      </Modal>

      <Modal
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        label="Confirm delete"
        className="confirm"
      >
        {confirmDelete && (
          <>
            <h2>
              delete {confirmDelete.type === "goal" ? confirmDelete.goal.name : confirmDelete.expense.name}?
            </h2>
            <p className="muted">
              {confirmDelete.type === "goal"
                ? "This deletes the goal and every day logged for it. It cannot be undone."
                : "This removes it and all its charges from the calendar. It cannot be undone; pause it instead to keep it."}
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => {
                  const target = confirmDelete;
                  setConfirmDelete(null);
                  startTransition(async () => {
                    if (target.type === "goal") {
                      if (focusGoal === target.goal.id) setFocusGoal(null);
                      await deleteGoal(target.goal.id);
                      setToast({ message: `Deleted ${target.goal.name}.` });
                    } else {
                      await deleteExpense(target.expense.id);
                      setToast({ message: `Deleted ${target.expense.name}.` });
                    }
                  });
                }}
              >
                delete
              </button>
              <button type="button" className="btn btn--quiet" autoFocus onClick={() => setConfirmDelete(null)}>
                keep it
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} label="Keyboard shortcuts" className="confirm">
        <h2>keyboard shortcuts</h2>
        <dl className="shortcuts">
          {SHORTCUTS.map(([keys, what]) => (
            <div key={keys}>
              <dt>
                <kbd>{keys}</kbd>
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <p className="muted">Right-click any day or goal for its options; the menu key works too.</p>
        <div className="form-actions">
          <button type="button" className="btn btn--quiet" autoFocus onClick={() => setShortcutsOpen(false)}>
            close
          </button>
        </div>
      </Modal>

      {toast && (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
