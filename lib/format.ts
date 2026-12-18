import type { DayState, Goal } from "./plan";

const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const wholeMoney = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const centsMoney = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Hours as "6h 15m", units as "1.5". `roundUp` rounds a plan up (to 5 minutes
 * or a tenth) so following it never leaves you short.
 */
export function formatUnits(goal: Pick<Goal, "kind">, units: number, roundUp = false): string {
  if (goal.kind === "money") {
    const minutes = roundUp ? Math.ceil((units * 60) / 5 - 1e-9) * 5 : Math.round(units * 60);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}m`;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
  }
  return decimal.format(roundUp ? Math.ceil(units * 10 - 1e-9) / 10 : units);
}

export function formatUnitsLong(goal: Pick<Goal, "kind" | "unit">, units: number, roundUp = false): string {
  const value = formatUnits(goal, units, roundUp);
  return goal.kind === "money" ? value : `${value} ${goal.unit}`;
}

export function formatMoney(goal: Pick<Goal, "currency">, amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `${goal.currency}${(Number.isInteger(rounded) ? wholeMoney : centsMoney).format(rounded)}`;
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
    case "off":
      return "day off";
    default:
      return null;
  }
}

/**
 * Reads what was typed into a day cell. Hours accept "6.5", "6,5", "6:30",
 * "6h30", "6h 30m" and "45m". Returns null for an empty cell, NaN for junk.
 */
export function parseAmount(kind: Goal["kind"], text: string): number | null {
  const value = text.trim().toLowerCase().replace(",", ".");
  if (value === "") return null;
  if (kind === "money") {
    const clock = /^(\d+):([0-5]?\d)$/.exec(value);
    if (clock) return +clock[1] + +clock[2] / 60;
    const hm = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m?)?$/.exec(value);
    if (hm && value.includes("h")) return +(hm[1] ?? 0) + +(hm[2] ?? 0) / 60;
    const minutes = /^(\d+)\s*m$/.exec(value);
    if (minutes) return +minutes[1] / 60;
  }
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}
