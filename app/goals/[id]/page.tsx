import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchiveButton, DeleteButton } from "@/components/goal-actions";
import { GoalForm } from "@/components/goal-form";
import { getGoal } from "@/lib/data";
import { getToday } from "@/lib/today";

export default function EditGoalPage({ params }: PageProps<"/goals/[id]">) {
  return (
    <div className="narrow">
      <Suspense fallback={<p className="muted">loading</p>}>
        <EditGoal params={params} />
      </Suspense>
    </div>
  );
}

async function EditGoal({ params }: Pick<PageProps<"/goals/[id]">, "params">) {
  const id = Number((await params).id);
  const [goal, today] = await Promise.all([Number.isInteger(id) ? getGoal(id) : null, getToday()]);
  if (!goal) notFound();

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{goal.name}</h1>
          <p className="muted">Changing the target or the dates re-plans every day still to come.</p>
        </div>
      </header>
      <GoalForm goal={goal} today={today} />
      <section className="section danger" aria-labelledby="manage-head">
        <h2 id="manage-head">archive or delete</h2>
        <p className="muted">Archiving hides the goal from the week and the calendar and keeps its history.</p>
        <div className="form-actions">
          <ArchiveButton id={goal.id} archived={goal.archived} />
          <DeleteButton id={goal.id} />
        </div>
      </section>
    </>
  );
}
