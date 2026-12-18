"use client";

import { useActionState, useState } from "react";
import { saveCourse, type FormState } from "@/app/actions";
import type { CourseSource, CourseView } from "@/lib/courses";
import { GOAL_COLORS, type GoalColor } from "@/lib/plan";
import { semesterLabel, semesterOf, shiftSemester } from "@/lib/uni";

interface Props {
  course?: CourseView;
  today: string;
  /** Colour for a new course: the first one no course uses yet. */
  color: GoalColor;
  onDone: () => void;
  onCancel: () => void;
}

export function CourseForm({ course, today, color, onDone, onCancel }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await saveCourse(prev, form);
    if (result.ok) onDone();
    return result;
  }, {});
  const [source, setSource] = useState<CourseSource>(course?.source ?? "ufind");
  const current = semesterOf(today);
  const semesters = [shiftSemester(current, -1), current, shiftSemester(current, 1)];
  if (course?.semester && !semesters.includes(course.semester)) semesters.unshift(course.semester);

  return (
    <form action={action} className="form">
      {course && <input type="hidden" name="id" value={course.id} />}

      <fieldset className="field">
        <legend>where it comes from</legend>
        <div className="segmented">
          {(["ufind", "ics"] as const).map((s) => (
            <label key={s}>
              <input type="radio" name="source" value={s} checked={source === s} onChange={() => setSource(s)} />
              <span>{s === "ufind" ? "u:find course" : "calendar link"}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {source === "ufind" ? (
        <>
          <div className="field-row">
            <label className="field">
              <span>course number</span>
              <input
                name="lv"
                required
                autoFocus
                inputMode="numeric"
                defaultValue={course?.lv ?? ""}
                placeholder="250139"
                pattern="\s*\d{3}\s*\d{3}\s*(-\s*\d{1,2})?\s*"
              />
            </label>
            <label className="field field--narrow">
              <span>group</span>
              <input name="group" inputMode="numeric" defaultValue={course?.group ?? 1} pattern="\d{1,2}" />
            </label>
          </div>
          <p className="field__note">
            The six-digit LV number from u:find or u:space. The group is the number after the dash, as in 250139-2.
          </p>
          <label className="field">
            <span>semester</span>
            <select name="semester" defaultValue={course?.semester ?? current}>
              {semesters.map((s) => (
                <option key={s} value={s}>
                  {semesterLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>short name (optional)</span>
            <input name="name" maxLength={80} defaultValue={course?.name ?? ""} placeholder="Analysis UE" />
          </label>
        </>
      ) : (
        <>
          <label className="field">
            <span>calendar link</span>
            <input
              name="url"
              type="url"
              required
              autoFocus
              defaultValue={course?.source === "ics" ? course.url : ""}
              placeholder="https://… .ics"
            />
          </label>
          <p className="field__note">
            Any .ics link that opens without signing in, such as the iCal link of a u:find search. Your u:find
            watchlist or Moodle export may work too; adding the link checks it. It refreshes on its own.
          </p>
          <label className="field">
            <span>name</span>
            <input name="name" required maxLength={80} defaultValue={course?.name ?? ""} placeholder="My watchlist" />
          </label>
        </>
      )}

      <fieldset className="field">
        <legend>colour</legend>
        <div className="swatches">
          {GOAL_COLORS.map((c) => (
            <label key={c} className="swatch" data-color={c}>
              <input type="radio" name="color" value={c} defaultChecked={(course?.color ?? color) === c} aria-label={c} />
              <span />
            </label>
          ))}
        </div>
      </fieldset>

      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}

      <div className="form-actions">
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending
            ? source === "ufind"
              ? "checking u:find"
              : "checking the link"
            : course
              ? "save changes"
              : "add class"}
        </button>
        <button type="button" className="btn btn--quiet" onClick={onCancel}>
          cancel
        </button>
      </div>
    </form>
  );
}
