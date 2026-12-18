// Universität Wien: which days have no lectures, computed for any study year.
//
// The Senate fixes the calendar per study year ("Einteilung des Studienjahres",
// Mitteilungsblatt). Published so far: 2025/26 to 2028/29 (MTBl 2025/26 Nr. 19-21).
// The rules below reproduce every published date; later years are estimates
// until the Senate publishes them.
// - Lecture periods: 1 Oct to 31 Jan and 1 Mar to 30 Jun.
// - Christmas break: Monday on or before 21 Dec to 6 Jan (7 Jan when 6 Jan is a Saturday).
// - Semester break: 1 Feb to the end of February.
// - Rector's Day (dies academicus): 12 March, the Monday after when it falls on a Sunday.
// - Easter break: Monday of Holy Week to the Sunday after Easter.
// - Whitsun break: the Saturday before Whit Sunday to Whit Monday.
// - Summer break: 1 Jul to 30 Sep.
// - Single days: 2 November (All Souls) and every Austrian public holiday.
//   St. Leopold's Day and bridge days are lecture days.
import { addDays, weekdayIndex } from "./dates";
import { easterSunday, holidayOn } from "./holidays";

export interface UniDayOff {
  /** English name. */
  name: string;
  nameDe: string;
  /** "break" spans days; "day" is a single lecture-free day. */
  kind: "break" | "day";
  start: string;
  end: string;
  /** True for study years the Senate has not published yet. */
  estimated: boolean;
}

/** Study years whose calendar the Senate has published (by the year they start). */
const PUBLISHED_FROM = 2025;
const PUBLISHED_TO = 2028;

const cache = new Map<number, UniDayOff[]>();

/** Lecture-free periods and days of the study year starting 1 October `year`. */
export function studyYearDaysOff(year: number): UniDayOff[] {
  const cached = cache.get(year);
  if (cached) return cached;
  const next = year + 1;
  const estimated = year < PUBLISHED_FROM || year > PUBLISHED_TO;
  const easter = easterSunday(next);
  const christmasStart = addDays(`${year}-12-21`, -weekdayIndex(`${year}-12-21`));
  const epiphany = `${next}-01-06`;
  const christmasEnd = weekdayIndex(epiphany) === 5 ? `${next}-01-07` : epiphany;
  const rector = weekdayIndex(`${next}-03-12`) === 6 ? `${next}-03-13` : `${next}-03-12`;
  const febEnd = addDays(`${next}-03-01`, -1);
  const span = (name: string, nameDe: string, start: string, end: string): UniDayOff => ({
    name,
    nameDe,
    kind: start === end ? "day" : "break",
    start,
    end,
    estimated,
  });
  const list = [
    span("All Souls' Day", "Allerseelen", `${year}-11-02`, `${year}-11-02`),
    span("Christmas break", "Weihnachtsferien", christmasStart, christmasEnd),
    span("Semester break", "Semesterferien", `${next}-02-01`, febEnd),
    span("Rector's Day", "Rektorstag", rector, rector),
    span("Easter break", "Osterferien", addDays(easter, -6), addDays(easter, 7)),
    span("Whitsun break", "Pfingstferien", addDays(easter, 48), addDays(easter, 50)),
    span("Summer break", "Sommerferien", `${next}-07-01`, `${next}-09-30`),
  ];
  cache.set(year, list);
  return list;
}

/** The study year a day belongs to, by the year it starts. */
function studyYearOf(day: string): number {
  const year = +day.slice(0, 4);
  return +day.slice(5, 7) >= 10 ? year : year - 1;
}

/** Why there are no lectures on `day`, or undefined on a lecture day (weekends count as lecture-free only inside breaks). */
export function uniDayOff(day: string): UniDayOff | undefined {
  const period = studyYearDaysOff(studyYearOf(day)).find((p) => day >= p.start && day <= p.end);
  if (period) return period;
  const holiday = holidayOn(day);
  if (holiday?.kind === "public") {
    return {
      name: holiday.name,
      nameDe: holiday.nameDe,
      kind: "day",
      start: day,
      end: day,
      estimated: false,
    };
  }
  return undefined;
}

/** The next lecture-free period or day that is current on or starts after `day`. */
export function nextUniDayOff(day: string): UniDayOff {
  const year = studyYearOf(day);
  const upcoming = [...studyYearDaysOff(year), ...studyYearDaysOff(year + 1)].find((p) => p.end >= day);
  // Every study year ends with a summer break that runs to 30 Sep, so one is always found.
  return upcoming as UniDayOff;
}

/** u:find's code for the semester a day falls in: "2026W" (Oct to Feb) or "2027S" (Mar to Sep). */
export function semesterOf(day: string): string {
  const year = +day.slice(0, 4);
  const month = +day.slice(5, 7);
  if (month >= 10) return `${year}W`;
  if (month <= 2) return `${year - 1}W`;
  return `${year}S`;
}

/** The semester after (n = 1) or before (n = -1) a u:find semester code. */
export function shiftSemester(semester: string, n: number): string {
  let year = +semester.slice(0, 4);
  let winter = semester.endsWith("W");
  for (let i = 0; i < Math.abs(n); i++) {
    if (n > 0) {
      if (winter) year += 1;
      winter = !winter;
    } else {
      if (!winter) year -= 1;
      winter = !winter;
    }
  }
  return `${year}${winter ? "W" : "S"}`;
}

export function semesterLabel(semester: string): string {
  const year = +semester.slice(0, 4);
  return semester.endsWith("W") ? `winter ${year}/${String(year + 1).slice(2)}` : `summer ${year}`;
}
