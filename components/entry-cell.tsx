"use client";

import { useState } from "react";
import { formatUnits, parseAmount } from "@/lib/format";
import type { DayState, GoalKind } from "@/lib/plan";

export type EntryValue = number | "none" | null;

interface Props {
  kind: GoalKind;
  state: DayState;
  /** Accessible name, e.g. "Freelance work, Friday Dec 18". */
  label: string;
  /** Shown under the input: the plan, "missed", earnings. */
  note: string | null;
  onSave: (value: EntryValue) => void;
  autoFocus?: boolean;
}

/**
 * One goal on one day: type what you did (hours accept 6.5, 6:30 or 6h 30m)
 * or mark the day "none". Saves on blur or Enter; clearing the field clears the day.
 * The parent saves optimistically; when the saved value changes the field follows
 * it without remounting, so focus and Tab order survive a save.
 */
export function EntryCell({ kind, state, label, note, onSave, autoFocus }: Props) {
  const saved = state.kind === "logged" ? formatUnits({ kind }, state.amount) : "";
  const [text, setText] = useState(saved);
  const [shownSaved, setShownSaved] = useState(saved);
  const [invalid, setInvalid] = useState(false);
  if (saved !== shownSaved) {
    setShownSaved(saved);
    setText(saved);
    setInvalid(false);
  }
  const skipped = state.kind === "none";

  function commit() {
    if (text.trim() === saved) return;
    const amount = parseAmount(kind, text);
    if (Number.isNaN(amount)) {
      setInvalid(true);
      return;
    }
    onSave(amount);
  }

  const placeholder = skipped ? "none" : state.kind === "planned" ? formatUnits({ kind }, state.amount, true) : "";

  return (
    <div className="cell" data-state={state.kind}>
      <input
        className="cell__input"
        aria-label={label}
        aria-invalid={invalid || undefined}
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          setInvalid(false);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape" && text !== saved) {
            e.stopPropagation();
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
        onClick={() => onSave(skipped ? null : "none")}
      >
        none
      </button>
      <span className="cell__note" aria-live="polite">
        {invalid ? (kind === "money" ? "use 6.5, 6:30 or 6h 30m" : "enter a number") : note}
      </span>
    </div>
  );
}
