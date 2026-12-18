// A small iCalendar (RFC 5545) reader for class timetables: every event comes
// out as wall-clock times in Vienna. Handles u:find feeds (one VEVENT per
// session, TZID=Europe/Vienna) and generic feeds (UTC times, other zones,
// weekly or daily RRULEs with EXDATE and moved occurrences, cancelled events).

export interface FeedEvent {
  /** "YYYY-MM-DD" in Vienna. */
  day: string;
  /** "HH:MM" in Vienna; null for all-day events. */
  start: string | null;
  end: string | null;
  summary: string;
  location: string;
  url: string | null;
}

const ZONE = "Europe/Vienna";
const MAX_OCCURRENCES = 400;

interface Prop {
  params: Record<string, string>;
  value: string;
}

type Props = Record<string, Prop[]>;

function parseLine(line: string): [string, Prop] | null {
  // The value starts at the first ':' outside a quoted parameter value.
  let quoted = false;
  let split = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') quoted = !quoted;
    else if (ch === ":" && !quoted) {
      split = i;
      break;
    }
  }
  if (split < 0) return null;
  const [name, ...rawParams] = line.slice(0, split).split(";");
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return [name.toUpperCase(), { params, value: line.slice(split + 1) }];
}

function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, ch: string) => (ch === "n" || ch === "N" ? "\n" : ch));
}

/** Wall-clock parts of an instant in a time zone. */
function wallIn(ms: number, zone: string): { day: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(ms);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

function zoneOffset(ms: number, zone: string): number {
  const { day, time } = wallIn(ms, zone);
  return Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), +time.slice(0, 2), +time.slice(3, 5)) - ms;
}

function validZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

interface Moment {
  day: string;
  time: string | null;
}

/** A DTSTART/DTEND/EXDATE value as Vienna wall-clock time. */
function toVienna(value: string, params: Record<string, string>): Moment | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, , utc] = m;
  const day = `${y}-${mo}-${d}`;
  if (h === undefined || params.VALUE === "DATE") return { day, time: null };
  const wall = Date.UTC(+y, +mo - 1, +d, +h, +mi);
  let ms: number;
  if (utc) ms = wall;
  else {
    const zone = params.TZID;
    // Floating times, Vienna, and zone names Intl does not know (Outlook's Windows
    // names) are read as Vienna wall time.
    if (!zone || zone === ZONE || !validZone(zone)) return { day, time: `${h}:${mi}` };
    ms = wall - zoneOffset(wall, zone);
    ms = wall - zoneOffset(ms, zone);
  }
  return wallIn(ms, ZONE);
}

function utcMs(day: string): number {
  return Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
}

function addDays(day: string, n: number): string {
  return new Date(utcMs(day) + n * 86_400_000).toISOString().slice(0, 10);
}

function daysApart(from: string, to: string): number {
  return Math.round((utcMs(to) - utcMs(from)) / 86_400_000);
}

const BYDAY: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 0 };

function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

/** The date part of a DATE or DATE-TIME value as written, "YYYY-MM-DD", in the value's own time frame. */
function rawDay(value: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(value.trim());
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** The value's time part as written ("T080000Z"), or "" for a DATE. */
function rawTime(value: string): string {
  return value.trim().slice(8);
}

/** Days an event repeats on, from its RRULE (DAILY or WEEKLY), first day included, in the event's own time frame. */
function expand(first: string, rule: string, untilLimit: string): string[] {
  const parts = Object.fromEntries(rule.split(";").map((p) => p.split("=") as [string, string]));
  const freq = parts.FREQ;
  if (freq !== "DAILY" && freq !== "WEEKLY") return [first];
  const interval = Math.max(1, Number(parts.INTERVAL) || 1);
  const count = parts.COUNT ? Number(parts.COUNT) : Infinity;
  const until = (parts.UNTIL && rawDay(parts.UNTIL)) || untilLimit;
  const last = until < untilLimit ? until : untilLimit;
  const byDay =
    freq === "WEEKLY" && parts.BYDAY
      ? parts.BYDAY.split(",").map((d) => BYDAY[d.slice(-2)]).filter((d) => d !== undefined)
      : [weekday(first)];
  const days: string[] = [];
  if (freq === "DAILY") {
    for (let d = first; d <= last && days.length < Math.min(count, MAX_OCCURRENCES); d = addDays(d, interval)) days.push(d);
    return days;
  }
  // Weekly: walk week by week from the week of the first day (weeks start Monday here).
  const weekStart = addDays(first, -((weekday(first) + 6) % 7));
  for (let w = weekStart; w <= last && days.length < Math.min(count, MAX_OCCURRENCES); w = addDays(w, 7 * interval)) {
    for (let i = 0; i < 7; i++) {
      const d = addDays(w, i);
      if (d < first || d > last || !byDay.includes(weekday(d))) continue;
      if (days.length >= Math.min(count, MAX_OCCURRENCES)) break;
      days.push(d);
    }
  }
  return days;
}

function first(props: Props, name: string): Prop | undefined {
  return props[name]?.[0];
}

/** Every session in an iCalendar text, sorted by day and time, duplicates removed. */
export function parseIcs(text: string): FeedEvent[] {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const events: Props[] = [];
  let current: Props | null = null;
  let depth = 0;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      current = {};
      depth = 0;
      continue;
    }
    if (!current) continue;
    if (line === "END:VEVENT") {
      events.push(current);
      current = null;
      continue;
    }
    // Skip nested components (VALARM).
    if (line.startsWith("BEGIN:")) depth++;
    else if (line.startsWith("END:")) depth--;
    else if (depth === 0) {
      const parsed = parseLine(line);
      if (parsed) (current[parsed[0]] ??= []).push(parsed[1]);
    }
  }

  // Occurrences moved or cancelled one by one: UID + original start day (as written).
  const overridden = new Set<string>();
  for (const props of events) {
    const rid = first(props, "RECURRENCE-ID");
    const uid = first(props, "UID")?.value;
    const day = rid && rawDay(rid.value);
    if (uid && day) overridden.add(`${uid}|${day}`);
  }

  const out = new Map<string, FeedEvent>();
  for (const props of events) {
    if (first(props, "STATUS")?.value.toUpperCase() === "CANCELLED") continue;
    const dtstart = first(props, "DTSTART");
    const startDay = dtstart && rawDay(dtstart.value);
    if (!dtstart || !startDay || !toVienna(dtstart.value, dtstart.params)) continue;
    const dtend = first(props, "DTEND");
    const endDay = dtend && rawDay(dtend.value);
    const summary = unescapeText(first(props, "SUMMARY")?.value ?? "").trim() || "Class";
    const location = unescapeText(first(props, "LOCATION")?.value ?? "")
      .replace(/\s{2,}/g, ", ")
      .trim();
    const url = first(props, "URL")?.value.trim() || null;
    const uid = first(props, "UID")?.value;
    const rule = first(props, "RRULE")?.value;
    const isOverride = Boolean(first(props, "RECURRENCE-ID"));

    // Repeats are expanded on the dates as written, then each one is converted, so a
    // UTC or foreign-zone series keeps its real time across daylight-saving changes.
    let days = [startDay];
    if (rule && !isOverride) {
      const excluded = new Set((props.EXDATE ?? []).flatMap((p) => p.value.split(",").map((v) => rawDay(v) ?? "")));
      days = expand(startDay, rule, addDays(startDay, 731)).filter(
        (d) => !excluded.has(d) && !(uid && overridden.has(`${uid}|${d}`)),
      );
    }
    const at = (day: string, prop: Prop) => toVienna(day.replaceAll("-", "") + rawTime(prop.value), prop.params);
    for (const day of days) {
      const start = at(day, dtstart);
      if (!start) continue;
      // Sessions end the same day; an event running past midnight ends at 24:00.
      const end = dtend && endDay ? at(addDays(day, daysApart(startDay, endDay)), dtend) : null;
      const endTime = start.time === null || !end ? null : end.day === start.day ? end.time : "24:00";
      const key = `${start.day}|${start.time}|${summary}`;
      if (!out.has(key)) out.set(key, { day: start.day, start: start.time, end: endTime, summary, location, url });
    }
  }
  return [...out.values()].sort((a, b) =>
    a.day === b.day ? (a.start ?? "").localeCompare(b.start ?? "") : a.day < b.day ? -1 : 1,
  );
}

/** u:find's SUMMARY: "250139-1 UE Introduction to Analysis". */
export function parseUfindSummary(summary: string): { lv: string; group: number; type: string; title: string } | null {
  const m = /^(\d{6})-(\d+)\s+([A-Z]{2,4})\s+(.+)$/.exec(summary);
  return m ? { lv: m[1], group: Number(m[2]), type: m[3], title: m[4].trim() } : null;
}
