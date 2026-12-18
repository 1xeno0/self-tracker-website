import { getEntries, getExpenses, getGoals } from "./data";
import type { Expense } from "./expenses";
import type { Entry, Goal } from "./plan";
import { getToday } from "./today";

/** Every goal (archived too), the entries of the active ones, and every expense. */
export async function loadPlanner(): Promise<{ today: string; goals: Goal[]; entries: Entry[]; expenses: Expense[] }> {
  const [today, goals, expenses] = await Promise.all([getToday(), getGoals({ archived: true }), getExpenses()]);
  const entries = await getEntries(goals.filter((g) => !g.archived).map((g) => g.id));
  return { today, goals, entries, expenses };
}
