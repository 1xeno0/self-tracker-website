import Link from "next/link";
import { Suspense } from "react";
import { EntryCell } from "@/components/entry-cell";
import { EmptyGoals, TableSkeleton } from "@/components/states";
import {
  WEEKDAYS,
  addDays,
  addMonths,
  eachDay,
  formatDay,
  formatMonth,
  isISODate,
  isMonth,
  lastDayOfMonth,
  startOfWeek,
} from "@/lib/dates";
import { formatUnits } from "@/lib/format";
import { dayState, type DayState } from "@/lib/plan";
import { dayNote, loadTracker } from "@/lib/tracker";

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <Suspense fallback={<TableSkeleton title="calendar" />}>
      <Calendar searchParams={searchParams} />
    </Suspense>
  );
}

function lineText(kind: "money" | "task", state: DayState): string | null {
  switch (state.kind) {
    case "logged":
      return formatUnits({ kind }, state.amount);
    case "planned":
      return state.amount > 0 ? formatUnits({ kind }, state.amount, true) : null;
    case "none":
      return "none";
    case "missed":
      return "missed";
    default:
      return null;
  }
}

async function Calendar({ searchParams }: Pick<PageProps<"/calendar">, "searchParams">) {
  const params = await searchParams;
  const { today, tracked } = await loadTracker();
  const month = isMonth(params.month) ? params.month : isISODate(params.day) ? params.day.slice(0, 7) : today.slice(0, 7);
  const first = `${month}-01`;
  const last = lastDayOfMonth(month);
  const selected = isISODate(params.day) && params.day.startsWith(month) ? params.day : today.startsWith(month) ? today : first;
  const gridDays = eachDay(startOfWeek(first), addDays(startOfWeek(last), 6));
  const href = (m: string, day?: string) => `/calendar?month=${m}${day ? `&day=${day}` : ""}`;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{formatMonth(month).toLowerCase()}</h1>
          <p className="muted">Pick a day to log it.</p>
        </div>
        <nav className="pager" aria-label="Months">
          <Link className="btn btn--quiet" href={href(addMonths(month, -1))}>
            previous
          </Link>
          {!today.startsWith(month) && (
            <Link className="btn btn--quiet" href="/calendar">
              this month
            </Link>
          )}
          <Link className="btn btn--quiet" href={href(addMonths(month, 1))}>
            next
          </Link>
        </nav>
      </header>

      {tracked.length === 0 ? (
        <EmptyGoals />
      ) : (
        <div className="calendar">
          <div className="month">
            <div className="month__row" aria-hidden="true">
              {WEEKDAYS.map((d) => (
                <span key={d} className="month__weekday">
                  {d}
                </span>
              ))}
            </div>
            {Array.from({ length: gridDays.length / 7 }, (_, w) => (
              <div key={w} className="month__row">
                {gridDays.slice(w * 7, w * 7 + 7).map((day) => (
                  <Link
                    key={day}
                    href={href(month, day)}
                    scroll={false}
                    className="month__day"
                    data-outside={!day.startsWith(month) || undefined}
                    data-today={day === today || undefined}
                    aria-current={day === selected ? "date" : undefined}
                    aria-label={formatDay(day, { weekday: "long", month: "long", day: "numeric" })}
                  >
                    <span className="month__date num">{formatDay(day, { day: "numeric" })}</span>
                    {tracked.map(({ goal, days, plan }) => {
                      const state = dayState(goal, plan, days.get(day), day, today);
                      const text = lineText(goal.kind, state);
                      return (
                        text && (
                          <span key={goal.id} className="month__line" data-state={state.kind}>
                            <span className="month__goal">{goal.name}</span>
                            <span className="num">{text}</span>
                          </span>
                        )
                      );
                    })}
                  </Link>
                ))}
              </div>
            ))}
          </div>

          <section className="day-panel" aria-labelledby="day-head">
            <h2 id="day-head">
              {selected === today ? "today, " : ""}
              {formatDay(selected, { weekday: "long", month: "short", day: "numeric" }).toLowerCase()}
            </h2>
            <ul className="day-panel__list">
              {tracked.map(({ goal, days, plan }) => {
                const state = dayState(goal, plan, days.get(selected), selected, today);
                return (
                  <li key={goal.id} className="day-panel__item">
                    <span className="goal-name">{goal.name}</span>
                    {state.kind === "outside" ? (
                      <span className="muted">not running this day</span>
                    ) : (
                      <EntryCell
                        key={`${selected}:${state.kind}:${"amount" in state ? state.amount : ""}`}
                        goalId={goal.id}
                        kind={goal.kind}
                        day={selected}
                        state={state}
                        label={`${goal.name}, ${formatDay(selected, { weekday: "long", month: "short", day: "numeric" })}`}
                        note={dayNote(goal, state)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
            <Link className="btn btn--quiet" href={`/?week=${selected}`}>
              open this week
            </Link>
          </section>
        </div>
      )}
    </>
  );
}
