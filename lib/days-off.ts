// Personal days off: a date taken off once, every week or every month.
// Pure rules and changes, shared by the server actions and the planner's optimistic view.
import { addDays, eachDay, lastDayOfMonth, weekdayIndex } from "./dates";

export const DAY_OFF_REPEATS = ["once", "weekly", "monthly"] as const;
export type DayOffRepeat = (typeof DAY_OFF_REPEATS)[number];

export interface DayOff {
  id: number;
  /** The first day off. Weekly rules repeat its weekday, monthly rules its day of the month. */
  day: string;
  repeat: DayOffRepeat;
  /** The last day the rule can fall on; null repeats with no end. */
  until: string | null;
  /** Single occurrences taken back with "not this time". */
  skips: string[];
}

/** Whether the rule falls on `day`, leaving its skipped occurrences aside. */
function fallsOn(rule: DayOff, day: string): boolean {
  if (day < rule.day || (rule.until !== null && day > rule.until)) return false;
  switch (rule.repeat) {
    case "once":
      return day === rule.day;
    case "weekly":
      return weekdayIndex(day) === weekdayIndex(rule.day);
    case "monthly": {
      // A rule on the 29th, 30th or 31st falls on the last day of a shorter
      // month: a 31st lands on April 30 and on February 28 (29 in leap years).
      const last = Number(lastDayOfMonth(day.slice(0, 7)).slice(8));
      return Number(day.slice(8)) === Math.min(Number(rule.day.slice(8)), last);
    }
  }
}

export function occursOn(rule: DayOff, day: string): boolean {
  return fallsOn(rule, day) && !rule.skips.includes(day);
}

/** Every rule that makes `day` a day off, in the order given (once rules first when loaded). */
export function rulesOn(rules: readonly DayOff[], day: string): DayOff[] {
  return rules.filter((rule) => occursOn(rule, day));
}

/** The rule that makes `day` a day off, if any. */
export function isDayOff(rules: readonly DayOff[], day: string): DayOff | undefined {
  return rules.find((rule) => occursOn(rule, day));
}

/** The days off from `from` to `to` (inclusive), each with the rule that makes it off. */
export function daysOffBetween(rules: readonly DayOff[], from: string, to: string): Map<string, DayOff> {
  const off = new Map<string, DayOff>();
  if (rules.length === 0) return off;
  for (const day of eachDay(from, to)) {
    const rule = isDayOff(rules, day);
    if (rule) off.set(day, rule);
  }
  return off;
}

/** "every week" for the tooltip and the screen reader. */
export function repeatLabel(repeat: DayOffRepeat): string {
  return repeat === "weekly" ? "every week" : repeat === "monthly" ? "every month" : "once";
}

/** Rows to write for a change; `id` of a new rule is null. */
export interface DayOffChange {
  add: { day: string; repeat: DayOffRepeat }[];
  remove: number[];
  skip: { id: number; day: string }[];
  unskip: { id: number; day: string }[];
  end: { id: number; until: string }[];
}

function emptyChange(): DayOffChange {
  return { add: [], remove: [], skip: [], unskip: [], end: [] };
}

/**
 * Takes the days off with the given repeat. A day already off by a rule of that
 * kind (any rule, for "once") stays as it is; a day skipped from such a rule
 * gets the skip back instead of a second rule.
 */
export function markChange(rules: readonly DayOff[], days: readonly string[], repeat: DayOffRepeat): DayOffChange {
  const change = emptyChange();
  const pending: DayOff[] = [];
  for (const day of [...new Set(days)].sort()) {
    const kin = [...rules, ...pending].filter((r) => repeat === "once" || r.repeat === repeat);
    if (kin.some((r) => occursOn(r, day))) continue;
    const skipped = kin.filter((r) => fallsOn(r, day) && r.skips.includes(day));
    if (skipped.length > 0) {
      change.unskip.push({ id: skipped[0].id, day });
      continue;
    }
    change.add.push({ day, repeat });
    pending.push({ id: 0, day, repeat, until: null, skips: [] });
  }
  return change;
}

/** Gives the days back: once rules on them go, repeating rules skip them. */
export function clearChange(rules: readonly DayOff[], days: readonly string[]): DayOffChange {
  const change = emptyChange();
  for (const day of new Set(days)) {
    for (const rule of rulesOn(rules, day)) {
      if (rule.repeat === "once") {
        if (!change.remove.includes(rule.id)) change.remove.push(rule.id);
      } else {
        change.skip.push({ id: rule.id, day });
      }
    }
  }
  return change;
}

/** Ends a repeating rule before `day`; one that would end before it starts goes. */
export function stopChange(rule: DayOff, day: string): DayOffChange {
  const change = emptyChange();
  if (day <= rule.day) change.remove.push(rule.id);
  else change.end.push({ id: rule.id, until: addDays(day, -1) });
  return change;
}

/** The rules after a change; new rules take the ids `newId` hands out. */
export function applyChange(rules: readonly DayOff[], change: DayOffChange, newId: () => number): DayOff[] {
  const next = rules
    .filter((rule) => !change.remove.includes(rule.id))
    .map((rule) => {
      const skip = change.skip.filter((s) => s.id === rule.id).map((s) => s.day);
      const unskip = change.unskip.filter((s) => s.id === rule.id).map((s) => s.day);
      const end = change.end.find((e) => e.id === rule.id);
      if (skip.length === 0 && unskip.length === 0 && !end) return rule;
      return {
        ...rule,
        until: end ? end.until : rule.until,
        skips: [...rule.skips.filter((d) => !unskip.includes(d)), ...skip],
      };
    });
  for (const { day, repeat } of change.add) next.push({ id: newId(), day, repeat, until: null, skips: [] });
  return next;
}
