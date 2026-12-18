import Link from "next/link";
import { formatDay } from "@/lib/dates";
import { formatMoney, formatUnits, formatUnitsLong } from "@/lib/format";
import type { TrackedGoal } from "@/lib/tracker";

/** Every active goal: how far along it is and what each remaining day needs. */
export function GoalLedger({ tracked }: { tracked: TrackedGoal[] }) {
  return (
    <div className="table-wrap">
      <table className="table ledger">
        <thead>
          <tr>
            <th scope="col">goal</th>
            <th scope="col">progress</th>
            <th scope="col" className="num">done</th>
            <th scope="col" className="num">to go</th>
            <th scope="col" className="num">a day from now</th>
            <th scope="col" className="num">even pace</th>
            <th scope="col">due</th>
            <th scope="col">status</th>
          </tr>
        </thead>
        <tbody>
          {tracked.map(({ goal, plan }) => {
            const share = plan.targetUnits > 0 ? Math.min(1, plan.doneUnits / plan.targetUnits) : 1;
            const money = goal.kind === "money" && goal.rate;
            return (
              <tr key={goal.id}>
                <th scope="row">
                  <Link className="row-link" href={`/goals/${goal.id}`}>
                    {goal.name}
                  </Link>
                  <span className="sub">
                    {money
                      ? `${formatMoney(goal, goal.target)} at ${formatMoney(goal, goal.rate ?? 0)}/h`
                      : formatUnitsLong(goal, goal.target)}
                  </span>
                </th>
                <td>
                  <span className="progress">
                    <span className="bar" style={{ "--share": `${share * 100}%` } as React.CSSProperties} />
                    {Math.round(share * 100)}%
                  </span>
                </td>
                <td className="num">
                  {formatUnits(goal, plan.doneUnits)}
                  {money && <span className="sub">{formatMoney(goal, plan.doneUnits * (goal.rate ?? 0))}</span>}
                </td>
                <td className="num">
                  {formatUnits(goal, plan.remainingUnits, true)}
                  {money && <span className="sub">{formatMoney(goal, plan.remainingUnits * (goal.rate ?? 0))}</span>}
                </td>
                <td className="num strong">
                  {plan.perDay === null ? "no days left" : formatUnitsLong(goal, plan.perDay, true)}
                  <span className="sub">
                    {plan.openDays} work {plan.openDays === 1 ? "day" : "days"} left
                  </span>
                </td>
                <td className="num">{formatUnitsLong(goal, plan.basePace, true)}</td>
                <td>{formatDay(goal.dueDate, { month: "short", day: "numeric" })}</td>
                <td>
                  <span className="status" data-status={plan.status}>
                    {plan.status}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
