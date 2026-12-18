# tracker

A personal tracker for two kinds of goals:

- **Paid hours toward an amount**: pay per hour, the amount you need, a due date and the days you can work. The tracker turns that into hours, then into what each remaining working day needs.
- **Tasks by a date**: a count ("10 problems") and a due date, spread over the days you can work.

Everything lives on one screen: your goals on the left, a month or week calendar on the right.

- **Goal cards** show progress, what each remaining day needs, and an input for today.
- **Click a day** in the calendar to log it: type what you did (hours accept `6.5`, `6:30` or `6h 30m`), or press **none** for a day you will not work. Every open day re-plans as you log: miss a day or mark one none and the rest of the days carry it.
- **Right-click** a day, a goal, a class or an expense (or use its ⋯ button) for its options: take a day off, start a goal on a date, edit, pause, hide, archive, delete.
- **Days off**: press **day off** in a day's popover, or right-click a day, to take it off once, every week or every month (a monthly day off on the 29th to 31st falls on the last day of shorter months). Ctrl/⌘-click, Shift-click or drag across days in the month (long-press on touch) to select several, then take them all off at once. A day off is no working day for any goal: its work spreads over the other days, though anything you log on it still counts. A repeating day off can be skipped just this time or stopped.
- **Expenses and subscriptions** repeat weekly, monthly or yearly. Their charges appear on the calendar, the sidebar shows the monthly total and how much of this month's expenses your logged work covers, and a paid-hours goal can take the expenses due before its deadline as its amount.
- **Paid tag**: each expense row has a **paid** tag for the charge that matters now (the oldest unpaid one already due, red when overdue). Click it to mark that charge paid and the row moves on to the next one; click again to undo. Charges can also be marked in a day's popover, and paid ones show green in the calendar. The list is sorted by the next unpaid charge.
- **Who pays**: *I pay all*, *split 50/50* (only your half counts toward totals, coverage and goal amounts), or *someone else pays* (shown greyed and crossed out in the calendar, never counted).
- **Paid by** decides the day money leaves, following Austrian banking rules:
  - **card**: on the billing date, weekends and holidays included (the bank books it a few business days later);
  - **direct debit**: on the due date, or the next bank business day when banks are closed (SEPA rulebook);
  - **standing order or transfer**: on the scheduled date, or the next bank business day (ZaDiG 2018 § 72).

  Banks are closed on weekends, the 13 Austrian public holidays, 24 December and Good Friday. A charge that moved shows a dashed outline and says why.
- **Holidays (Vienna)** appear in each day's corner by their German name; days banks are closed are shaded.
- **Uni Wien days without lectures**: Christmas, semester, Easter, Whitsun and summer breaks, All Souls' Day, Rector's Day and public holidays, computed from the Senate's calendar rules (published through 2028/29; later years are marked estimated). The sidebar says whether today has lectures and when the next break starts.
- **Classes** come from u:find. Add a course by its six-digit LV number and group, or paste any `.ics` link that opens without signing in (tested with a u:find search's iCal link; the u:find watchlist and Moodle exports are untested). Dates, times and rooms appear in the calendar and refresh hourly; u:find's terms allow temporary caching only, so sessions are never stored. This tracker is not provided by the University of Vienna.
- **Keyboard:** `t` today, `←`/`→` or `j`/`k` previous/next, `m` month, `w` week, `c` new goal, `e` new expense, `u` new class, `?` all shortcuts.

## Run locally

```bash
npm install
npm run dev
```

Without `DATABASE_URL` the app keeps its data in an embedded Postgres (PGlite) under `./.data`.

## Deploy on Vercel with sync across devices

1. Push the repository and import it in Vercel.
2. In the project, open **Storage** and add a **Neon** Postgres database. Vercel sets `DATABASE_URL` for you. The tables are created on first request.
3. Add an environment variable `APP_PASSWORD`. With it set, every page asks for the password once per device and keeps you signed in for a year.
4. Redeploy.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string. Unset: local PGlite. |
| `APP_PASSWORD` | Password that guards the tracker. Unset locally: no sign-in. Unset on Vercel or with `DATABASE_URL`: the tracker stays locked until you set it. |
| `PGLITE_DIR` | Optional folder for the local database (default `./.data/pglite`). |

"Today" follows each browser's own time zone.
