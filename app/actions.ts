"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { AUTH_COOKIE, authMode, authToken } from "@/lib/auth-token";
import { isISODate } from "@/lib/dates";
import { CADENCES, PAYMENT_METHODS } from "@/lib/expenses";
import { GOAL_COLORS } from "@/lib/plan";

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

/** Marks a whole day "none" for the given goals, or clears it for them. */
export async function markDay(day: string, goalIds: number[], value: "none" | null) {
  await requireAuth();
  if (!isISODate(day) || !goalIds.every(Number.isInteger)) throw new Error("Bad day");
  if (goalIds.length === 0) return;
  if (value === null) {
    await query("delete from entries where day = $1 and goal_id = any($2::int[])", [day, goalIds]);
  } else {
    await query(
      `insert into entries (goal_id, day, amount, skipped)
       select id, $1, null, true from unnest($2::int[]) as id
       on conflict (goal_id, day) do update set amount = null, skipped = true`,
      [day, goalIds],
    );
  }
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
  const startDate = form.get("startDate");
  const endDate = form.get("endDate") || null;

  if (!name) return { error: "Give it a name." };
  if (name.length > 80 || currency.length > 3) return { error: "That name is too long." };
  if (amount === null) return { error: "Enter what it costs." };
  if (!isISODate(startDate)) return { error: "Pick the next charge date." };
  if (endDate !== null && (!isISODate(endDate) || endDate < startDate)) {
    return { error: "The end date has to come after the next charge." };
  }

  const values = [kind, name, amount, currency, cadence, startDate, endDate, method];
  if (id === null) {
    await query(
      `insert into expenses (kind, name, amount, currency, cadence, start_date, end_date, method)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      values,
    );
  } else {
    await query(
      `update expenses set kind = $1, name = $2, amount = $3, currency = $4, cadence = $5,
       start_date = $6, end_date = $7, method = $8 where id = $9`,
      [...values, id],
    );
  }
  refresh();
  return { ok: true };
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
