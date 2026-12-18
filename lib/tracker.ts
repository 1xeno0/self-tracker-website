import { getEntries, getGoals } from "./data";
import { formatMoney } from "./format";
import { entriesByGoal, planGoal, type DayState, type Entry, type Goal, type GoalPlan } from "./plan";
import { getToday } from "./today";

export interface TrackedGoal {
  goal: Goal;
  /** This goal's entries keyed by day. */
  days: Map<string, Entry>;
  plan: GoalPlan;
}

/** Active goals with their entries and today's plan. */
export async function loadTracker(): Promise<{ today: string; tracked: TrackedGoal[] }> {
  const [today, goals] = await Promise.all([getToday(), getGoals({ archived: false })]);
  const byGoal = entriesByGoal(await getEntries(goals.map((g) => g.id)));
  const tracked = goals.map((goal) => {
    const days = byGoal.get(goal.id) ?? new Map<string, Entry>();
    return { goal, days, plan: planGoal(goal, days, today) };
  });
  return { today, tracked };
}

/** The line under a day's input. */
export function dayNote(goal: Goal, state: DayState): string | null {
  switch (state.kind) {
    case "logged":
      return goal.kind === "money" && goal.rate ? formatMoney(goal, state.amount * goal.rate) : null;
    case "planned":
      return state.amount > 0 ? "plan" : "met";
    case "missed":
      return "missed";
    case "rest":
      return "rest day";
    default:
      return null;
  }
}
