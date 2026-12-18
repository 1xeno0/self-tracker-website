// Classes: courses imported from u:find (University of Vienna) or any iCalendar link.
import type { GoalColor } from "./plan";

export type CourseSource = "ufind" | "ics";

export interface Course {
  id: number;
  source: CourseSource;
  /** u:find course number (LV-Nummer), six digits. */
  lv: string | null;
  /** u:find semester code, e.g. "2026W". */
  semester: string | null;
  group: number | null;
  /** The iCalendar feed the sessions come from. */
  url: string;
  /** Your own short name; empty to use the feed's title. */
  name: string;
  color: GoalColor;
  hidden: boolean;
}

/** A course as the planner shows it: its title from the feed and whether the feed loaded. */
export interface CourseView extends Course {
  title: string;
  /** Course type from u:find: VO, UE, SE, PS, VU … */
  type: string | null;
  error: string | null;
}

export interface ClassSession {
  courseId: number;
  color: GoalColor;
  day: string;
  start: string | null;
  end: string | null;
  /** The event's own title (a generic feed can hold many courses). */
  title: string;
  type: string | null;
  room: string;
  url: string | null;
}

export const LV_PATTERN = /^\d{6}$/;
export const SEMESTER_PATTERN = /^\d{4}[WS]$/;

export function ufindFeedUrl(lv: string, semester: string, group: number): string {
  return `https://m1-ufind.univie.ac.at/courses/${lv}/${semester}/${group}/ww.ics`;
}

export function ufindCourseUrl(lv: string, semester: string): string {
  return `https://ufind.univie.ac.at/de/course.html?lv=${lv}&semester=${semester}`;
}

export function courseName(course: CourseView): string {
  return course.name || course.title;
}

export function sessionsByDay(sessions: ClassSession[]): Map<string, ClassSession[]> {
  const byDay = new Map<string, ClassSession[]>();
  for (const s of sessions) byDay.set(s.day, [...(byDay.get(s.day) ?? []), s]);
  for (const list of byDay.values()) list.sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
  return byDay;
}

export function timeRange(session: Pick<ClassSession, "start" | "end">): string {
  if (!session.start) return "all day";
  return session.end ? `${session.start} to ${session.end}` : session.start;
}
