import { Suspense } from "react";
import { GoalForm } from "@/components/goal-form";
import { getToday } from "@/lib/today";

export default function NewGoalPage() {
  return (
    <div className="narrow">
      <header className="page-head">
        <div>
          <h1>new goal</h1>
          <p className="muted">Set the target and the deadline; the plan follows.</p>
        </div>
      </header>
      <Suspense fallback={<p className="muted">loading</p>}>
        <NewGoalForm />
      </Suspense>
    </div>
  );
}

async function NewGoalForm() {
  return <GoalForm today={await getToday()} />;
}
