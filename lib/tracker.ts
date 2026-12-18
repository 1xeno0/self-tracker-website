import { getEntries, getGoals } from "./data";
import type { Entry, Goal } from "./plan";
import { getToday } from "./today";

/** Every goal (archived too) and the entries of the active ones. */
export async function loadPlanner(): Promise<{ today: string; goals: Goal[]; entries: Entry[] }> {
  const [today, goals] = await Promise.all([getToday(), getGoals({ archived: true })]);
  const entries = await getEntries(goals.filter((g) => !g.archived).map((g) => g.id));
  return { today, goals, entries };
}
