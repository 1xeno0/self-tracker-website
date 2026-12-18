import { connection } from "next/server";
import { query } from "./db";
import { requireAuth } from "./auth";
import { addDays } from "./dates";
import type { Course, CourseSource } from "./courses";
import type { DayOff, DayOffRepeat } from "./days-off";
import type { Cadence, Expense, ExpenseKind, Payment, PaymentMethod, Share } from "./expenses";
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
  share: Share;
  start_date: string;
  end_date: string | null;
  paused: boolean;
}

export async function getExpenses(): Promise<Expense[]> {
  await beforeRead();
  const rows = await query<ExpenseRow>(
    "select id, kind, name, amount, currency, cadence, method, share, start_date, end_date, paused from expenses order by paused, name, id",
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    amount: r.amount,
    currency: r.currency,
    cadence: r.cadence,
    method: r.method,
    share: r.share,
    startDate: r.start_date,
    endDate: r.end_date,
    paused: r.paused,
  }));
}

interface CourseRow {
  id: number;
  source: CourseSource;
  lv: string | null;
  semester: string | null;
  grp: number | null;
  url: string;
  name: string;
  color: GoalColor;
  hidden: boolean;
}

export async function getCourses(): Promise<Course[]> {
  await beforeRead();
  const rows = await query<CourseRow>(
    "select id, source, lv, semester, grp, url, name, color, hidden from courses order by hidden, id",
  );
  return rows.map((r) => ({
    id: r.id,
    source: r.source,
    lv: r.lv,
    semester: r.semester,
    group: r.grp,
    url: r.url,
    name: r.name,
    color: r.color,
    hidden: r.hidden,
  }));
}

interface DayOffRow {
  id: number;
  day: string;
  repeat: DayOffRepeat;
  until: string | null;
  skips: string[];
}

/** Every day-off rule with its skipped days; once rules first so a day names its plainest reason. */
export async function getDaysOff(): Promise<DayOff[]> {
  await beforeRead();
  return readDaysOff();
}

/** The rules without the per-request checks, for server actions that already ran them. */
export async function readDaysOff(): Promise<DayOff[]> {
  const rows = await query<DayOffRow>(
    `select d.id, d.day, d.repeat, d.until,
       coalesce(array_agg(s.day order by s.day) filter (where s.day is not null), '{}') as skips
     from days_off d left join day_off_skips s on s.day_off_id = d.id
     group by d.id
     order by case d.repeat when 'once' then 0 when 'weekly' then 1 else 2 end, d.day, d.id`,
  );
  return rows.map((r) => ({ id: r.id, day: r.day, repeat: r.repeat, until: r.until, skips: r.skips }));
}

/** Charges marked paid in the last year and ahead; older ones no longer decide anything. */
export async function getPayments(today: string): Promise<Payment[]> {
  await beforeRead();
  const rows = await query<{ expense_id: number; due: string }>(
    "select expense_id, due from expense_payments where due >= $1",
    [addDays(today, -400)],
  );
  return rows.map((r) => ({ expenseId: r.expense_id, due: r.due }));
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
