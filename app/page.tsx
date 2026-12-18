import { Suspense } from "react";
import { Planner } from "@/components/planner";
import { isISODate } from "@/lib/dates";
import { loadPlanner } from "@/lib/tracker";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<PlannerSkeleton />}>
      <PlannerData searchParams={searchParams} />
    </Suspense>
  );
}

async function PlannerData({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const params = await searchParams;
  const { today, goals, entries, expenses, payments, courses, sessions, daysOff } = await loadPlanner();
  return (
    <Planner
      goals={goals}
      entries={entries}
      expenses={expenses}
      payments={payments}
      courses={courses}
      sessions={sessions}
      daysOff={daysOff}
      today={today}
      initialView={params.view === "week" ? "week" : "month"}
      initialDay={isISODate(params.d) ? params.d : today}
    />
  );
}

function PlannerSkeleton() {
  return (
    <div className="planner" aria-busy="true" aria-label="Loading">
      <div className="sidebar">
        {Array.from({ length: 3 }, (_, i) => (
          <span key={i} className="skeleton skeleton--card" />
        ))}
      </div>
      <div className="board">
        <span className="skeleton skeleton--head" />
        <span className="skeleton skeleton--grid" />
      </div>
    </div>
  );
}
