"use client";

import { formatDay, weekdayIndex } from "@/lib/dates";
import { courseName, type ClassSession, type CourseView } from "@/lib/courses";
import { uniDayOff, nextUniDayOff } from "@/lib/uni";
import { Icon } from "./icons";
import { eventAnchor, type Anchor } from "./overlays";

interface Props {
  courses: CourseView[];
  sessions: ClassSession[];
  today: string;
  onNew: () => void;
  onMenu: (course: CourseView, anchor: Anchor) => void;
  onReload: () => void;
  reloading: boolean;
}

const short = (day: string) => formatDay(day, { weekday: "short", month: "short", day: "numeric" });

/** "Christmas break, no lectures until Wed, Jan 6." or "Lecture day. Next without lectures: …". */
function uniStatus(today: string): { off: boolean; text: string } {
  const off = uniDayOff(today);
  if (off) {
    const what = `${off.name} (${off.nameDe})`;
    return { off: true, text: off.start === off.end || off.end === today ? `${what}, no lectures today.` : `${what}, no lectures until ${short(off.end)}.` };
  }
  const next = nextUniDayOff(today);
  const when = next.start === next.end ? `on ${short(next.start)}` : `from ${short(next.start)} to ${short(next.end)}`;
  const weekend = weekdayIndex(today) >= 5;
  return {
    off: weekend,
    text: `${weekend ? "Weekend" : "Lecture day"}. Next without lectures: ${next.name} ${when}${next.estimated ? " (estimated)" : ""}.`,
  };
}

export function ClassesPanel({ courses, sessions, today, onNew, onMenu, onReload, reloading }: Props) {
  const status = uniStatus(today);
  const nextByCourse = new Map<number, ClassSession>();
  for (const s of sessions) {
    if (s.day < today) continue;
    const seen = nextByCourse.get(s.courseId);
    if (!seen || s.day < seen.day || (s.day === seen.day && (s.start ?? "") < (seen.start ?? ""))) nextByCourse.set(s.courseId, s);
  }

  return (
    <section className="classes" aria-labelledby="classes-head">
      <header className="sidebar__head">
        <div>
          <h2 id="classes-head">classes</h2>
          <p className="muted">Universität Wien</p>
        </div>
        <button type="button" className="btn btn--quiet btn--icon-text" onClick={onNew}>
          <Icon name="plus" />
          add
        </button>
      </header>

      <p className="uni-status" data-off={status.off || undefined}>
        {status.text}
      </p>

      {courses.length === 0 ? (
        <p className="sidebar__empty-line">
          Add a course by its u:find number and its dates and rooms show up in the calendar, kept up to date.
        </p>
      ) : (
        <ul className="expense-list course-list">
          {courses.map((course) => {
            const next = nextByCourse.get(course.id);
            let meta: string;
            if (course.error) meta = "could not load, retrying on the next visit";
            else if (course.hidden) meta = "hidden from the calendar";
            // The room's first part ("Hörsaal 17"); the full address is in the calendar.
            else if (next) meta = `next ${short(next.day)}${next.start ? ` ${next.start}` : ""}${next.room ? `, ${next.room.split(",")[0]}` : ""}`;
            else meta = "no more dates";
            return (
              <li
                key={course.id}
                data-color={course.color}
                data-paused={course.hidden || undefined}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onMenu(course, eventAnchor(e));
                }}
              >
                <div className="expense-list__main">
                  <span className="expense-list__name">
                    {course.type && <span className="course-list__type">{course.type}</span>}
                    {courseName(course)}
                  </span>
                  <span className="expense-list__meta" data-error={course.error ? "" : undefined}>
                    {meta}
                  </span>
                </div>
                <span className="expense-list__amount">
                  {course.lv && (
                    <>
                      {course.lv}
                      <span className="expense-list__per">group {course.group}</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`More for ${courseName(course)}`}
                  onClick={(e) => onMenu(course, e.currentTarget.getBoundingClientRect())}
                >
                  <Icon name="more" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {courses.length > 0 && (
        <p className="classes__foot">
          Dates and rooms from u:find, refreshed hourly.{" "}
          <button type="button" className="link-btn" onClick={onReload} disabled={reloading}>
            {reloading ? "refreshing" : "refresh now"}
          </button>
          <br />
          This tracker is not provided by the University of Vienna.
        </p>
      )}
    </section>
  );
}
