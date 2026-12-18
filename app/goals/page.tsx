import Link from "next/link";
import { Suspense } from "react";
import { ArchiveButton } from "@/components/goal-actions";
import { EmptyGoals, TableSkeleton } from "@/components/states";
import { WEEKDAYS, formatDay } from "@/lib/dates";
import { getGoals } from "@/lib/data";
import { formatMoney, formatUnitsLong } from "@/lib/format";
import { EVERY_DAY, MON_TO_FRI, type Goal } from "@/lib/plan";

export default function GoalsPage() {
  return (
    <Suspense fallback={<TableSkeleton title="goals" />}>
      <Goals />
    </Suspense>
  );
}

function workDaysText(mask: number): string {
  if (mask === EVERY_DAY) return "every day";
  if (mask === MON_TO_FRI) return "weekdays";
  return WEEKDAYS.filter((_, i) => mask & (1 << i)).join(", ");
}

function targetText(goal: Goal): string {
  return goal.kind === "money"
    ? `${formatMoney(goal, goal.target)} at ${formatMoney(goal, goal.rate ?? 0)}/h`
    : formatUnitsLong(goal, goal.target);
}

async function Goals() {
  const goals = await getGoals({ archived: true });
  const short = { month: "short", day: "numeric" } as const;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>goals</h1>
          <p className="muted">What you are working toward, and by when.</p>
        </div>
        <Link className="btn btn--primary" href="/goals/new">
          add a goal
        </Link>
      </header>

      {goals.length === 0 ? (
        <EmptyGoals />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">goal</th>
                <th scope="col">target</th>
                <th scope="col">runs</th>
                <th scope="col">work days</th>
                <th scope="col">
                  <span className="visually-hidden">actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {goals.map((goal) => (
                <tr key={goal.id} data-archived={goal.archived || undefined}>
                  <th scope="row">
                    <Link className="row-link" href={`/goals/${goal.id}`}>
                      {goal.name}
                    </Link>
                    {goal.archived && <span className="sub">archived</span>}
                  </th>
                  <td className="num">{targetText(goal)}</td>
                  <td className="num">
                    {formatDay(goal.startDate, short)} to {formatDay(goal.dueDate, short)}
                  </td>
                  <td>{workDaysText(goal.workDays)}</td>
                  <td className="actions">
                    <Link className="btn btn--quiet" href={`/goals/${goal.id}`}>
                      edit
                    </Link>
                    <ArchiveButton id={goal.id} archived={goal.archived} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
