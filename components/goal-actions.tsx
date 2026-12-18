"use client";

import { useState, useTransition } from "react";
import { deleteGoal, setArchived } from "@/app/actions";

export function ArchiveButton({ id, archived }: { id: number; archived: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="btn btn--quiet"
      disabled={pending}
      onClick={() => startTransition(() => setArchived(id, !archived))}
    >
      {archived ? "restore" : "archive"}
    </button>
  );
}

/** Deleting also deletes every logged day, so it takes a second click. */
export function DeleteButton({ id }: { id: number }) {
  const [armed, setArmed] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!armed) {
    return (
      <button type="button" className="btn btn--quiet" onClick={() => setArmed(true)}>
        delete goal
      </button>
    );
  }
  return (
    <span className="confirm" role="group" aria-label="Confirm delete">
      <span>Delete it and every logged day?</span>
      <button
        type="button"
        className="btn btn--danger"
        disabled={pending}
        onClick={() => startTransition(() => deleteGoal(id))}
      >
        {pending ? "deleting" : "delete"}
      </button>
      <button type="button" className="btn btn--quiet" onClick={() => setArmed(false)}>
        keep it
      </button>
    </span>
  );
}
