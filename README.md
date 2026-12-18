# tracker

A personal tracker for two kinds of goals:

- **Paid hours toward an amount**: pay per hour, the amount you need, a due date and the days you can work. The tracker turns that into hours, then into what each remaining working day needs.
- **Tasks by a date**: a count ("10 problems") and a due date, spread over the days you can work.

Log each day in the **week** view (the main view) or the **calendar**: type what you did (hours accept `6.5`, `6:30` or `6h 30m`), or press **none** for a day you will not work. Every open day re-plans as you log: miss a day or mark one none and the rest of the days carry it.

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
