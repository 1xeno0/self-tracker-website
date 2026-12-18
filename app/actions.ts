"use server";

import { cookies } from "next/headers";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { AUTH_COOKIE, authMode, authToken } from "@/lib/auth-token";
import { isISODate } from "@/lib/dates";
import { readDaysOff } from "@/lib/data";
import {
  DAY_OFF_REPEATS,
  clearChange,
  markChange,
  stopChange,
  type DayOffChange,
  type DayOffRepeat,
} from "@/lib/days-off";
import { LV_PATTERN, SEMESTER_PATTERN, ufindFeedUrl } from "@/lib/courses";
import { CADENCES, PAYMENT_METHODS, SHARES } from "@/lib/expenses";
import { FeedError, feedTag, loadFeed } from "@/lib/feeds";
import { GOAL_COLORS } from "@/lib/plan";
import { semesterLabel } from "@/lib/uni";

export interface FormState {
  error?: string;
  ok?: boolean;
}

/** `value`: a number of hours/units, "none" for a day off, null to clear the day. */
export async function saveEntry(goalId: number, day: string, value: number | "none" | null) {
  await requireAuth();
  if (!Number.isInteger(goalId) || !isISODate(day)) throw new Error("Bad entry");
  if (value === null) {
    await query("delete from entries where goal_id = $1 and day = $2", [goalId, day]);
  } else {
    if (value !== "none" && !(Number.isFinite(value) && value >= 0 && value <= 1e6)) {
      throw new Error("Bad amount");
    }
    await query(
      `insert into entries (goal_id, day, amount, skipped) values ($1, $2, $3, $4)
       on conflict (goal_id, day) do update set amount = excluded.amount, skipped = excluded.skipped`,
      [goalId, day, value === "none" ? null : value, value === "none"],
    );
  }
  refresh();
}

/** Clears what was logged on a day for the given goals. */
export async function clearDay(day: string, goalIds: number[]) {
  await requireAuth();
  if (!isISODate(day) || !goalIds.every(Number.isInteger)) throw new Error("Bad day");
  if (goalIds.length === 0) return;
  await query("delete from entries where day = $1 and goal_id = any($2::int[])", [day, goalIds]);
  refresh();
}

const MAX_DAYS_OFF_AT_ONCE = 400;

function validDays(days: unknown): days is string[] {
  return Array.isArray(days) && days.length > 0 && days.length <= MAX_DAYS_OFF_AT_ONCE && days.every(isISODate);
}

async function writeDayOffChange({ add, remove, skip, unskip, end }: DayOffChange) {
  if (remove.length > 0) await query("delete from days_off where id = any($1::int[])", [remove]);
  if (skip.length > 0) {
    await query(
      `insert into day_off_skips (day_off_id, day) select * from unnest($1::int[], $2::text[])
       on conflict do nothing`,
      [skip.map((s) => s.id), skip.map((s) => s.day)],
    );
  }
  if (unskip.length > 0) {
    await query(
      `delete from day_off_skips s using unnest($1::int[], $2::text[]) as u(id, day)
       where s.day_off_id = u.id and s.day = u.day`,
      [unskip.map((s) => s.id), unskip.map((s) => s.day)],
    );
  }
  for (const { id, until } of end) await query("update days_off set until = $2 where id = $1", [id, until]);
  if (add.length > 0) {
    await query("insert into days_off (day, repeat) select * from unnest($1::text[], $2::text[])", [
      add.map((a) => a.day),
      add.map((a) => a.repeat),
    ]);
  }
}

/** Takes the given days off once, or from each of them on every week or every month. */
export async function markDaysOff(days: string[], repeat: DayOffRepeat) {
  await requireAuth();
  if (!validDays(days) || !DAY_OFF_REPEATS.includes(repeat)) throw new Error("Bad days off");
  await writeDayOffChange(markChange(await readDaysOff(), days, repeat));
  refresh();
}

/** Makes the given days working days again: once rules go, repeating rules skip just these days. */
export async function clearDaysOff(days: string[]) {
  await requireAuth();
  if (!validDays(days)) throw new Error("Bad days");
  await writeDayOffChange(clearChange(await readDaysOff(), days));
  refresh();
}

/** Ends a repeating day off from `day` on; the days before it stay off. */
export async function stopDayOff(id: number, day: string) {
  await requireAuth();
  if (!Number.isInteger(id) || !isISODate(day)) throw new Error("Bad day off");
  const rule = (await readDaysOff()).find((r) => r.id === id);
  if (!rule) return;
  await writeDayOffChange(stopChange(rule, day));
  refresh();
}

function positive(form: FormData, field: string): number | null {
  const n = Number(String(form.get(field) ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function saveGoal(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAuth();
  const id = form.get("id") ? Number(form.get("id")) : null;
  const kind = form.get("kind") === "task" ? "task" : "money";
  const name = String(form.get("name") ?? "").trim();
  const startDate = form.get("startDate");
  const dueDate = form.get("dueDate");
  const workDays = form
    .getAll("workDays")
    .map(Number)
    .filter((d) => Number.isInteger(d) && d >= 0 && d < 7)
    .reduce((mask, d) => mask | (1 << d), 0);
  const target = positive(form, "target");
  const rate = kind === "money" ? positive(form, "rate") : null;
  const currency = String(form.get("currency") ?? "").trim() || "$";
  const unit = kind === "money" ? "h" : String(form.get("unit") ?? "").trim() || "tasks";
  const color = GOAL_COLORS.find((c) => c === form.get("color")) ?? "violet";

  if (!name) return { error: "Give the goal a name." };
  if (name.length > 80 || currency.length > 3 || unit.length > 24) return { error: "That name is too long." };
  if (kind === "money" && rate === null) return { error: "Enter what the work pays per hour." };
  if (target === null) {
    return { error: kind === "money" ? "Enter the amount you need to earn." : "Enter how many you need to finish." };
  }
  if (!isISODate(startDate) || !isISODate(dueDate)) return { error: "Pick a start and a due date." };
  if (dueDate < startDate) return { error: "The due date comes before the start." };
  if (workDays === 0) return { error: "Pick at least one day you can work." };

  const values = [kind, name, unit, rate, currency, target, startDate, dueDate, workDays, color];
  if (id === null) {
    await query(
      `insert into goals (kind, name, unit, rate, currency, target, start_date, due_date, work_days, color)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      values,
    );
  } else {
    await query(
      `update goals set kind = $1, name = $2, unit = $3, rate = $4, currency = $5, target = $6,
       start_date = $7, due_date = $8, work_days = $9, color = $10 where id = $11`,
      [...values, id],
    );
  }
  refresh();
  return { ok: true };
}

export async function saveExpense(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAuth();
  const id = form.get("id") ? Number(form.get("id")) : null;
  const kind = form.get("kind") === "subscription" ? "subscription" : "expense";
  const name = String(form.get("name") ?? "").trim();
  const amount = positive(form, "amount");
  const currency = String(form.get("currency") ?? "").trim() || "$";
  const cadence = CADENCES.find((c) => c === form.get("cadence")) ?? "monthly";
  const method = PAYMENT_METHODS.find((m) => m === form.get("method")) ?? "card";
  const share = SHARES.find((s) => s === form.get("share")) ?? "mine";
  const startDate = form.get("startDate");
  const endDate = form.get("endDate") || null;

  if (!name) return { error: "Give it a name." };
  if (name.length > 80 || currency.length > 3) return { error: "That name is too long." };
  if (amount === null) return { error: "Enter what it costs." };
  if (!isISODate(startDate)) return { error: "Pick the next charge date." };
  if (endDate !== null && (!isISODate(endDate) || endDate < startDate)) {
    return { error: "The end date has to come after the next charge." };
  }

  const values = [kind, name, amount, currency, cadence, startDate, endDate, method, share];
  if (id === null) {
    await query(
      `insert into expenses (kind, name, amount, currency, cadence, start_date, end_date, method, share)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      values,
    );
  } else {
    await query(
      `update expenses set kind = $1, name = $2, amount = $3, currency = $4, cadence = $5,
       start_date = $6, end_date = $7, method = $8, share = $9 where id = $10`,
      [...values, id],
    );
  }
  refresh();
  return { ok: true };
}

/** Marks one charge of an expense paid (or not), by the date it was due. */
export async function setChargePaid(expenseId: number, due: string, paid: boolean) {
  await requireAuth();
  if (!Number.isInteger(expenseId) || !isISODate(due)) throw new Error("Bad charge");
  if (paid) {
    await query("insert into expense_payments (expense_id, due) values ($1, $2) on conflict do nothing", [
      expenseId,
      due,
    ]);
  } else {
    await query("delete from expense_payments where expense_id = $1 and due = $2", [expenseId, due]);
  }
  refresh();
}

export async function setExpensePaused(id: number, paused: boolean) {
  await requireAuth();
  await query("update expenses set paused = $2 where id = $1", [id, paused]);
  refresh();
}

export async function deleteExpense(id: number) {
  await requireAuth();
  await query("delete from expenses where id = $1", [id]);
  refresh();
}

export async function saveCourse(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAuth();
  const id = form.get("id") ? Number(form.get("id")) : null;
  const source = form.get("source") === "ics" ? "ics" : "ufind";
  const name = String(form.get("name") ?? "").trim();
  const color = GOAL_COLORS.find((c) => c === form.get("color")) ?? "teal";
  if (name.length > 80) return { error: "That name is too long." };

  let url: string;
  let lv: string | null = null;
  let semester: string | null = null;
  let group: number | null = null;
  if (source === "ufind") {
    // "250139-2" carries the group after the dash.
    const [lvPart, groupPart] = String(form.get("lv") ?? "").replace(/\s/g, "").split("-");
    lv = lvPart;
    group = Number(groupPart || form.get("group") || 1);
    semester = String(form.get("semester") ?? "");
    if (!LV_PATTERN.test(lv)) return { error: "Enter the six-digit course number from u:find, e.g. 250139." };
    if (!Number.isInteger(group) || group < 1 || group > 99) return { error: "The group is a number like 1 or 2." };
    if (!SEMESTER_PATTERN.test(semester)) return { error: "Pick a semester." };
    url = ufindFeedUrl(lv, semester, group);
  } else {
    url = String(form.get("url") ?? "").trim().replace(/^webcals?:\/\//i, "https://");
    if (!name) return { error: "Give the calendar a name." };
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return { error: "Paste the full calendar link, starting with https://." };
    }
    if (parsed.protocol !== "https:") return { error: "The calendar link has to start with https://." };
  }

  // Check the feed before saving so a typo never lands in the sidebar.
  try {
    const events = await loadFeed(url);
    if (source === "ufind" && events.length === 0) {
      return {
        error: `u:find lists no dates for group ${group} of ${lv} in ${semesterLabel(semester!)}. Check the group and the semester.`,
      };
    }
  } catch (error) {
    const reason = error instanceof FeedError ? error.reason : "failed";
    if (source === "ufind" && reason === "not-found") {
      return { error: `u:find has no course ${lv} in ${semesterLabel(semester!)}.` };
    }
    if (reason === "not-calendar") return { error: "That link does not lead to a calendar (.ics)." };
    if (reason === "not-found") return { error: "Nothing is at that link. Copy it again." };
    return { error: "The calendar did not answer. Try again in a moment." };
  }

  const values = [source, lv, semester, group, url, name, color];
  if (id === null) {
    await query(
      "insert into courses (source, lv, semester, grp, url, name, color) values ($1, $2, $3, $4, $5, $6, $7)",
      values,
    );
  } else {
    await query(
      "update courses set source = $1, lv = $2, semester = $3, grp = $4, url = $5, name = $6, color = $7 where id = $8",
      [...values, id],
    );
  }
  updateTag(feedTag(url));
  refresh();
  return { ok: true };
}

export async function setCourseHidden(id: number, hidden: boolean) {
  await requireAuth();
  await query("update courses set hidden = $2 where id = $1", [id, hidden]);
  refresh();
}

export async function deleteCourse(id: number) {
  await requireAuth();
  await query("delete from courses where id = $1", [id]);
  refresh();
}

/** Fetches every class feed again now instead of waiting for the hourly refresh. */
export async function reloadClasses() {
  await requireAuth();
  const rows = await query<{ url: string }>("select url from courses");
  for (const { url } of rows) updateTag(feedTag(url));
  refresh();
}

export async function setArchived(id: number, archived: boolean) {
  await requireAuth();
  await query("update goals set archived = $2 where id = $1", [id, archived]);
  refresh();
}

export async function deleteGoal(id: number) {
  await requireAuth();
  await query("delete from goals where id = $1", [id]);
  refresh();
}

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const password = process.env.APP_PASSWORD;
  if (!password) {
    if (authMode() === "misconfigured") return { error: "Set APP_PASSWORD in the deployment first." };
    redirect("/");
  }
  if (form.get("password") !== password) return { error: "That password is wrong." };
  (await cookies()).set(AUTH_COOKIE, await authToken(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect("/login");
}
