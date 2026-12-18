// Pure planning maths, shared by server pages and the goal form preview.
import { eachDay, weekdayIndex } from "./dates";
import { daysOffBetween, type DayOff } from "./days-off";

export type GoalKind = "money" | "task";

export const GOAL_COLORS = ["violet", "blue", "teal", "green", "amber", "rose"] as const;
export type GoalColor = (typeof GOAL_COLORS)[number];

export interface Goal {
  id: number;
  kind: GoalKind;
  name: string;
  /** "h" for money goals, the counted thing for task goals ("problems"). */
  unit: string;
  /** Pay per hour; money goals only. */
  rate: number | null;
  currency: string;
  /** Money to earn (money goals) or units to finish (task goals). */
  target: number;
  startDate: string;
  dueDate: string;
  /** Bit i set = weekday i (0 = Monday) is a working day. */
  workDays: number;
  color: GoalColor;
  archived: boolean;
}

export interface Entry {
  goalId: number;
  day: string;
  /** Null when the day is marked "none". */
  amount: number | null;
  skipped: boolean;
}

export const MON_TO_FRI = 0b0011111;
export const EVERY_DAY = 0b1111111;

export type GoalStatus = "upcoming" | "ahead" | "on track" | "behind" | "done" | "overdue";

export interface GoalPlan {
  /** Hours (money goals) or units (task goals) the whole goal needs. */
  targetUnits: number;
  doneUnits: number;
  remainingUnits: number;
  /** Working days from today to the due date not yet logged, marked none or taken off. */
  openDays: number;
  /** What each open day needs from now on; null when no open day is left. */
  perDay: number | null;
  /** The even pace over every working day of the goal. */
  basePace: number;
  status: GoalStatus;
  /** Days off between the goal's start and due date, each with the rule that makes it off. */
  daysOff: Map<string, DayOff>;
}

export type DayState =
  | { kind: "outside" }
  | { kind: "logged"; amount: number }
  | { kind: "none" }
  | { kind: "missed" }
  | { kind: "planned"; amount: number }
  | { kind: "rest" }
  | { kind: "off"; rule: DayOff };

export function targetUnits(goal: Pick<Goal, "kind" | "target" | "rate">): number {
  if (goal.kind === "money") return goal.rate ? goal.target / goal.rate : 0;
  return goal.target;
}

export function isWorkDay(goal: Goal, day: string): boolean {
  return (
    day >= goal.startDate &&
    day <= goal.dueDate &&
    (goal.workDays & (1 << weekdayIndex(day))) !== 0
  );
}

/**
 * `entries` holds this goal's entries keyed by day. Days off are no working
 * days: the work re-spreads over the others, while work logged on them still counts.
 */
export function planGoal(
  goal: Goal,
  entries: Map<string, Entry>,
  today: string,
  dayOffRules: readonly DayOff[],
): GoalPlan {
  const total = targetUnits(goal);
  let done = 0;
  for (const entry of entries.values()) done += entry.amount ?? 0;
  const remaining = Math.max(0, total - done);

  const daysOff = daysOffBetween(dayOffRules, goal.startDate, goal.dueDate);
  const workDays = eachDay(goal.startDate, goal.dueDate).filter((d) => isWorkDay(goal, d) && !daysOff.has(d));
  const from = today > goal.startDate ? today : goal.startDate;
  const openDays = workDays.filter((d) => d >= from && !entries.has(d)).length;
  const perDay = openDays > 0 ? remaining / openDays : remaining > 0 ? null : 0;
  const basePace = workDays.length > 0 ? total / workDays.length : total;

  let status: GoalStatus;
  if (remaining <= 1e-9) status = "done";
  else if (today > goal.dueDate) status = "overdue";
  else if (today < goal.startDate) status = "upcoming";
  else if (perDay === null || perDay > basePace * 1.02) status = "behind";
  else if (perDay < basePace * 0.98) status = "ahead";
  else status = "on track";

  return { targetUnits: total, doneUnits: done, remainingUnits: remaining, openDays, perDay, basePace, status, daysOff };
}

export function dayState(
  goal: Goal,
  plan: GoalPlan,
  entry: Entry | undefined,
  day: string,
  today: string,
): DayState {
  if (day < goal.startDate || day > goal.dueDate) return { kind: "outside" };
  if (entry) return entry.skipped ? { kind: "none" } : { kind: "logged", amount: entry.amount ?? 0 };
  if (!isWorkDay(goal, day)) return { kind: "rest" };
  const off = plan.daysOff.get(day);
  if (off) return { kind: "off", rule: off };
  if (day < today) return { kind: "missed" };
  return { kind: "planned", amount: plan.perDay ?? plan.remainingUnits };
}

/** The amount a day stands for: logged work, or the plan for a day still to come. */
export function dayAmount(state: DayState): number {
  return state.kind === "logged" || state.kind === "planned" ? state.amount : 0;
}

export interface TrackedGoal {
  goal: Goal;
  /** This goal's entries keyed by day. */
  days: Map<string, Entry>;
  plan: GoalPlan;
}

export function trackGoals(
  goals: Goal[],
  entries: Entry[],
  today: string,
  dayOffRules: readonly DayOff[],
): TrackedGoal[] {
  const byGoal = entriesByGoal(entries);
  return goals.map((goal) => {
    const days = byGoal.get(goal.id) ?? new Map<string, Entry>();
    return { goal, days, plan: planGoal(goal, days, today, dayOffRules) };
  });
}

function entriesByGoal(entries: Entry[]): Map<number, Map<string, Entry>> {
  const byGoal = new Map<number, Map<string, Entry>>();
  for (const entry of entries) {
    let days = byGoal.get(entry.goalId);
    if (!days) byGoal.set(entry.goalId, (days = new Map()));
    days.set(entry.day, entry);
  }
  return byGoal;
}
