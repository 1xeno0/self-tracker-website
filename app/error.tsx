"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="empty">
      <h2>the tracker could not load</h2>
      <p className="muted">
        The database did not answer or your sign-in expired. Check DATABASE_URL in the deployment, then try again.
      </p>
      <button type="button" className="btn btn--primary" onClick={() => retry()}>
        try again
      </button>
    </div>
  );
}
