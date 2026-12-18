import { connection } from "next/server";
import { query } from "./db";
import { requireAuth } from "./auth";
import type { Entry, Goal, GoalKind } from "./plan";

interface GoalRow {
  id: number;
  kind: GoalKind;
  name: string;
  unit: string;
  rate: number | null;
  currency: string;
  target: number;
  start_date: string;
  due_date: string;
  work_days: number;
  archived: boolean;
}

interface EntryRow {
  goal_id: number;
  day: string;
  amount: number | null;
  skipped: boolean;
}

const GOAL_COLUMNS =
  "id, kind, name, unit, rate, currency, target, start_date, due_date, work_days, archived";

function toGoal(row: GoalRow): Goal {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    unit: row.unit,
    rate: row.rate,
    currency: row.currency,
    target: row.target,
    startDate: row.start_date,
    dueDate: row.due_date,
    workDays: row.work_days,
    archived: row.archived,
  };
}

/** Data is per-request: never read at build time, never without the sign-in. */
async function beforeRead(): Promise<void> {
  await connection();
  await requireAuth();
}

export async function getGoals({ archived }: { archived: boolean }): Promise<Goal[]> {
  await beforeRead();
  const rows = await query<GoalRow>(
    `select ${GOAL_COLUMNS} from goals ${archived ? "" : "where not archived"} order by archived, due_date, id`,
  );
  return rows.map(toGoal);
}

export async function getGoal(id: number): Promise<Goal | null> {
  await beforeRead();
  const [row] = await query<GoalRow>(`select ${GOAL_COLUMNS} from goals where id = $1`, [id]);
  return row ? toGoal(row) : null;
}

/** Every entry of the given goals: plans need the whole history to sum progress. */
export async function getEntries(goalIds: number[]): Promise<Entry[]> {
  if (goalIds.length === 0) return [];
  await beforeRead();
  const rows = await query<EntryRow>(
    "select goal_id, day, amount, skipped from entries where goal_id = any($1::int[])",
    [goalIds],
  );
  return rows.map((r) => ({ goalId: r.goal_id, day: r.day, amount: r.amount, skipped: r.skipped }));
}
