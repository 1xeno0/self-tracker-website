import Link from "next/link";

export function EmptyGoals() {
  return (
    <div className="empty">
      <h2>nothing to track yet</h2>
      <p className="muted">
        Add a goal: hours of paid work toward an amount you need, or a count of tasks due by a date. The tracker
        works out what each day needs.
      </p>
      <Link className="btn btn--primary" href="/goals/new">
        add a goal
      </Link>
    </div>
  );
}

export function TableSkeleton({ title }: { title: string }) {
  return (
    <div aria-busy="true">
      <header className="page-head">
        <div>
          <h1>{title}</h1>
          <p className="muted">loading</p>
        </div>
      </header>
      <div className="skeleton" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <span key={i} className="skeleton__row" />
        ))}
      </div>
    </div>
  );
}
