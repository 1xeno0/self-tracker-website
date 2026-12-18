"use client";

import { useState, useTransition } from "react";
import { saveEntry } from "@/app/actions";
import { formatUnits, parseAmount } from "@/lib/format";
import type { DayState, GoalKind } from "@/lib/plan";

interface Props {
  goalId: number;
  kind: GoalKind;
  day: string;
  state: DayState;
  /** Accessible name, e.g. "Upwork, Monday Dec 14". */
  label: string;
  /** Shown under the input: the plan, "missed", earnings. */
  note: string | null;
}

/**
 * One goal on one day: type what you did (hours accept 6.5, 6:30 or 6h 30m)
 * or mark the day "none". Saves on blur or Enter; clearing the field clears the day.
 */
export function EntryCell({ goalId, kind, day, state, label, note }: Props) {
  const saved = state.kind === "logged" ? formatUnits({ kind }, state.amount) : "";
  const [text, setText] = useState(saved);
  const [invalid, setInvalid] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const skipped = state.kind === "none";

  function save(value: number | "none" | null) {
    setFailed(false);
    startTransition(async () => {
      try {
        await saveEntry(goalId, day, value);
      } catch {
        setFailed(true);
      }
    });
  }

  function commit() {
    if (text.trim() === saved) return;
    const amount = parseAmount(kind, text);
    if (Number.isNaN(amount)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    save(amount);
  }

  const placeholder = skipped ? "none" : state.kind === "planned" ? formatUnits({ kind }, state.amount, true) : "";

  return (
    <div className="cell" data-state={state.kind} data-pending={pending || undefined}>
      <input
        className="cell__input"
        aria-label={label}
        aria-invalid={invalid || undefined}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          setInvalid(false);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setText(saved);
            setInvalid(false);
          }
        }}
      />
      <button
        type="button"
        className="cell__none"
        aria-pressed={skipped}
        aria-label={`${label}: ${skipped ? "clear none" : "mark none"}`}
        onClick={() => {
          setText("");
          save(skipped ? null : "none");
        }}
      >
        none
      </button>
      <span className="cell__note" aria-live="polite">
        {failed
          ? "not saved, try again"
          : invalid
            ? kind === "money"
              ? "use 6.5, 6:30 or 6h 30m"
              : "enter a number"
            : note}
      </span>
    </div>
  );
}
