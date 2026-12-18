"use client";

import { useEffect } from "react";

/** On a phone the week table scrolls sideways; start it at today's column. */
export function ScrollToToday() {
  useEffect(() => {
    const today = document.querySelector<HTMLElement>(".week thead .is-today");
    const wrap = today?.closest<HTMLElement>(".table-wrap");
    const sticky = wrap?.querySelector<HTMLElement>(".week th:first-child");
    if (!today || !wrap || wrap.scrollWidth <= wrap.clientWidth) return;
    wrap.scrollLeft = today.offsetLeft - (sticky?.offsetWidth ?? 0);
  }, []);
  return null;
}
