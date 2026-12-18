import type { ClassSession, Course, CourseView } from "./courses";
import { getCourses, getDaysOff, getEntries, getExpenses, getGoals, getPayments } from "./data";
import type { DayOff } from "./days-off";
import type { Expense, Payment } from "./expenses";
import { fetchFeed } from "./feeds";
import { parseUfindSummary } from "./ics";
import type { Entry, Goal } from "./plan";
import { getToday } from "./today";

interface PlannerData {
  today: string;
  goals: Goal[];
  entries: Entry[];
  expenses: Expense[];
  payments: Payment[];
  courses: CourseView[];
  sessions: ClassSession[];
  daysOff: DayOff[];
}

/** Every goal (archived too), the entries of the active ones, every expense, the classes and the days off. */
export async function loadPlanner(): Promise<PlannerData> {
  const [today, goals, expenses, courses, daysOff] = await Promise.all([
    getToday(),
    getGoals({ archived: true }),
    getExpenses(),
    getCourses(),
    getDaysOff(),
  ]);
  const [entries, classes, payments] = await Promise.all([
    getEntries(goals.filter((g) => !g.archived).map((g) => g.id)),
    loadClasses(courses),
    getPayments(today),
  ]);
  return { today, goals, entries, expenses, payments, daysOff, ...classes };
}

/** Sessions of every shown course. A feed that fails leaves its course with an error and no sessions. */
async function loadClasses(courses: Course[]): Promise<{ courses: CourseView[]; sessions: ClassSession[] }> {
  // Hidden courses are fetched too (cached) so the sidebar can still name them.
  const feeds = await Promise.allSettled(courses.map((c) => fetchFeed(c.url)));
  const sessions: ClassSession[] = [];
  const views = courses.map((course, i): CourseView => {
    const feed = feeds[i];
    if (feed.status === "rejected") {
      return { ...course, title: course.lv ? `Course ${course.lv}` : "Calendar", type: null, error: "could not load" };
    }
    const firstUfind = feed.value.map((e) => parseUfindSummary(e.summary)).find((p) => p !== null);
    for (const event of course.hidden ? [] : feed.value) {
      const ufind = parseUfindSummary(event.summary);
      sessions.push({
        courseId: course.id,
        color: course.color,
        day: event.day,
        start: event.start,
        end: event.end,
        title: course.source === "ufind" && course.name ? course.name : (ufind?.title ?? event.summary),
        type: ufind?.type ?? null,
        room: event.location,
        url: event.url,
      });
    }
    const title = course.source === "ufind" ? (firstUfind?.title ?? `Course ${course.lv}`) : "Calendar link";
    return { ...course, title, type: course.source === "ufind" ? (firstUfind?.type ?? null) : null, error: null };
  });
  return { courses: views, sessions };
}
