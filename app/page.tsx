import Link from "next/link";
import { Suspense } from "react";
import { EntryCell } from "@/components/entry-cell";
import { GoalLedger } from "@/components/goal-ledger";
import { ScrollToToday } from "@/components/scroll-to-today";
import { EmptyGoals, TableSkeleton } from "@/components/states";
import { addDays, eachDay, formatDay, isISODate, startOfWeek } from "@/lib/dates";
import { formatUnits } from "@/lib/format";
import { dayAmount, dayState } from "@/lib/plan";
import { dayNote, loadTracker } from "@/lib/tracker";

export default function WeekPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<TableSkeleton title="this week" />}>
      <Week searchParams={searchParams} />
    </Suspense>
  );
}

async function Week({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { week } = await searchParams;
  const { today, tracked } = await loadTracker();
  const weekStart = startOfWeek(isISODate(week) ? week : today);
  const days = eachDay(weekStart, addDays(weekStart, 6));
  const isThisWeek = days.includes(today);
  const range = `${formatDay(days[0], { month: "short", day: "numeric" })} to ${formatDay(days[6], { month: "short", day: "numeric" })}`;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{isThisWeek ? "this week" : `week of ${formatDay(weekStart, { month: "short", day: "numeric" })}`}</h1>
          <p className="muted">{range}</p>
        </div>
        <nav className="pager" aria-label="Weeks">
          <Link className="btn btn--quiet" href={`/?week=${addDays(weekStart, -7)}`}>
            previous
          </Link>
          {!isThisWeek && (
            <Link className="btn btn--quiet" href="/">
              this week
            </Link>
          )}
          <Link className="btn btn--quiet" href={`/?week=${addDays(weekStart, 7)}`}>
            next
          </Link>
        </nav>
      </header>

      {tracked.length === 0 ? (
        <EmptyGoals />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table week">
              <thead>
                <tr>
                  <th scope="col">goal</th>
                  {days.map((day) => (
                    <th
                      key={day}
                      scope="col"
                      className={day === today ? "is-today" : undefined}
                      aria-current={day === today ? "date" : undefined}
                    >
                      {formatDay(day, { weekday: "short" }).toLowerCase()}{" "}
                      <span className="num">{formatDay(day, { day: "numeric" })}</span>
                    </th>
                  ))}
                  <th scope="col" className="num">
                    week
                  </th>
                </tr>
              </thead>
              <tbody>
                {tracked.map(({ goal, days: entries, plan }) => {
                  let logged = 0;
                  let planned = 0;
                  const cells = days.map((day) => {
                    const state = dayState(goal, plan, entries.get(day), day, today);
                    if (state.kind === "logged") logged += state.amount;
                    planned += dayAmount(state);
                    return { day, state };
                  });
                  return (
                    <tr key={goal.id}>
                      <th scope="row">
                        <span className="goal-name">{goal.name}</span>
                        <span className="sub">{goal.kind === "money" ? "hours" : goal.unit}</span>
                      </th>
                      {cells.map(({ day, state }) => (
                        <td key={day} className={day === today ? "is-today" : undefined}>
                          {state.kind === "outside" ? (
                            <span className="cell-outside" aria-label="outside this goal">
                              –
                            </span>
                          ) : (
                            <EntryCell
                              key={`${state.kind}:${"amount" in state ? state.amount : ""}`}
                              goalId={goal.id}
                              kind={goal.kind}
                              day={day}
                              state={state}
                              label={`${goal.name}, ${formatDay(day, { weekday: "long", month: "short", day: "numeric" })}`}
                              note={dayNote(goal, state)}
                            />
                          )}
                        </td>
                      ))}
                      <td className="num week-total">
                        {formatUnits(goal, logged)}
                        <span className="sub">of {formatUnits(goal, planned, true)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {isThisWeek && <ScrollToToday />}

          <section className="section" aria-labelledby="goals-head">
            <div className="section-head">
              <h2 id="goals-head">where each goal stands</h2>
              <Link className="btn btn--quiet" href="/goals/new">
                add a goal
              </Link>
            </div>
            <GoalLedger tracked={tracked} />
          </section>
        </>
      )}
    </>
  );
}
