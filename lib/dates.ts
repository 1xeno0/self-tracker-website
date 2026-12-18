// Calendar dates as "YYYY-MM-DD" strings. All arithmetic runs in UTC so a
// date never shifts with the server's or the browser's time zone.

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** The browser keeps its IANA time zone here so the server knows the visitor's "today". */
export const TZ_COOKIE = "tz";

function toUTC(day: string): number {
  return Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
}

function fromUTC(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isISODate(value: unknown): value is string {
  return typeof value === "string" && ISO_DATE.test(value) && fromUTC(toUTC(value)) === value;
}

export function addDays(day: string, n: number): string {
  return fromUTC(toUTC(day) + n * DAY_MS);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUTC(to) - toUTC(from)) / DAY_MS);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(day: string): number {
  return (new Date(toUTC(day)).getUTCDay() + 6) % 7;
}

export function startOfWeek(day: string): string {
  return addDays(day, -weekdayIndex(day));
}

export function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}$/.test(value) && isISODate(`${value}-01`);
}

export function addMonths(month: string, n: number): string {
  const d = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export function lastDayOfMonth(month: string): string {
  return addDays(`${addMonths(month, 1)}-01`, -1);
}

export function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(toUTC(day));
}

export function formatMonth(month: string): string {
  return formatDay(`${month}-01`, { month: "long", year: "numeric" });
}

/** Today's date in the given IANA time zone, falling back to UTC. */
export function todayIn(timeZone: string | undefined): string {
  const opts: Intl.DateTimeFormatOptions = { year: "numeric", month: "2-digit", day: "2-digit" };
  try {
    return new Intl.DateTimeFormat("en-CA", { ...opts, timeZone: timeZone || "UTC" }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", { ...opts, timeZone: "UTC" }).format(new Date());
  }
}
