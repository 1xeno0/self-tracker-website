import { connection } from "next/server";
import { query } from "./db";
import { requireAuth } from "./auth";
import type { Cadence, Expense, ExpenseKind, PaymentMethod } from "./expenses";
import type { Entry, Goal, GoalColor, GoalKind } from "./plan";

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
  color: GoalColor;
  archived: boolean;
}

interface EntryRow {
  goal_id: number;
  day: string;
  amount: number | null;
  skipped: boolean;
}

const GOAL_COLUMNS =
  "id, kind, name, unit, rate, currency, target, start_date, due_date, work_days, color, archived";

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
    color: row.color,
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

interface ExpenseRow {
  id: number;
  kind: ExpenseKind;
  name: string;
  amount: number;
  currency: string;
  cadence: Cadence;
  method: PaymentMethod;
  start_date: string;
  end_date: string | null;
  paused: boolean;
}

export async function getExpenses(): Promise<Expense[]> {
  await beforeRead();
  const rows = await query<ExpenseRow>(
    "select id, kind, name, amount, currency, cadence, method, start_date, end_date, paused from expenses order by paused, name, id",
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    amount: r.amount,
    currency: r.currency,
    cadence: r.cadence,
    method: r.method,
    startDate: r.start_date,
    endDate: r.end_date,
    paused: r.paused,
  }));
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
