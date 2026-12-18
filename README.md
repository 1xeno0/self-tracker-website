# tracker

A personal tracker for two kinds of goals:

- **Paid hours toward an amount**: pay per hour, the amount you need, a due date and the days you can work. The tracker turns that into hours, then into what each remaining working day needs.
- **Tasks by a date**: a count ("10 problems") and a due date, spread over the days you can work.

Everything lives on one screen: your goals on the left, a month or week calendar on the right.

- **Goal cards** show progress, what each remaining day needs, and an input for today.
- **Click a day** in the calendar to log it: type what you did (hours accept `6.5`, `6:30` or `6h 30m`), or press **none** for a day you will not work. Every open day re-plans as you log: miss a day or mark one none and the rest of the days carry it.
- **Right-click** a day, a goal or an expense (or use its ⋯ button) for its options: mark a day off, start a goal on a date, edit, pause, archive, delete.
- **Expenses and subscriptions** repeat weekly, monthly or yearly. Their charges appear on the calendar, the sidebar shows the monthly total and how much of this month's expenses your logged work covers, and a paid-hours goal can take the expenses due before its deadline as its amount.
- **Keyboard:** `t` today, `←`/`→` or `j`/`k` previous/next, `m` month, `w` week, `c` new goal, `e` new expense, `?` all shortcuts.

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
