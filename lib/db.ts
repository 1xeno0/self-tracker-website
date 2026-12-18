// One query function over two drivers: Neon Postgres when DATABASE_URL is set
// (Vercel), an embedded PGlite database in ./.data otherwise (local use).
import { mkdirSync } from "node:fs";

type Row = Record<string, unknown>;

interface Driver {
  query(text: string, params?: unknown[]): Promise<Row[]>;
}

const SCHEMA = [
  `create table if not exists goals (
    id serial primary key,
    kind text not null check (kind in ('money', 'task')),
    name text not null,
    unit text not null,
    rate double precision,
    currency text not null default '$',
    target double precision not null,
    start_date text not null,
    due_date text not null,
    work_days integer not null default 127,
    archived boolean not null default false,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists entries (
    goal_id integer not null references goals(id) on delete cascade,
    day text not null,
    amount double precision,
    skipped boolean not null default false,
    primary key (goal_id, day)
  )`,
  "alter table goals add column if not exists color text not null default 'violet'",
  `create table if not exists expenses (
    id serial primary key,
    kind text not null check (kind in ('expense', 'subscription')),
    name text not null,
    amount double precision not null,
    currency text not null default '$',
    cadence text not null check (cadence in ('weekly', 'monthly', 'yearly')),
    start_date text not null,
    end_date text,
    paused boolean not null default false,
    created_at timestamptz not null default now()
  )`,
  "alter table expenses add column if not exists method text not null default 'card'",
  "alter table expenses add column if not exists share text not null default 'mine'",
  `create table if not exists expense_payments (
    expense_id integer not null references expenses(id) on delete cascade,
    due text not null,
    paid_at timestamptz not null default now(),
    primary key (expense_id, due)
  )`,
  `create table if not exists courses (
    id serial primary key,
    source text not null check (source in ('ufind', 'ics')),
    lv text,
    semester text,
    grp integer,
    url text not null,
    name text not null default '',
    color text not null default 'teal',
    hidden boolean not null default false,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists days_off (
    id serial primary key,
    day text not null,
    repeat text not null check (repeat in ('once', 'weekly', 'monthly')),
    until text,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists day_off_skips (
    day_off_id integer not null references days_off(id) on delete cascade,
    day text not null,
    primary key (day_off_id, day)
  )`,
];

// Two cold starts creating the schema at once can collide on the catalog;
// the loser sees one of these and the tables exist either way.
const ALREADY_EXISTS: Record<string, true> = { "42P07": true, "23505": true };

function errorCode(error: unknown): string {
  return error && typeof error === "object" && "code" in error ? String(error.code) : "";
}

async function connect(): Promise<Driver> {
  // Drivers load lazily: the one not in use (PGlite ships a WASM build) is never pulled in.
  let driver: Driver;
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    driver = { query: (text, params = []) => sql.query(text, params) as Promise<Row[]> };
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
    mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir);
    driver = { query: async (text, params = []) => (await db.query<Row>(text, params)).rows };
  }
  return driver;
}

async function migrate(driver: Driver): Promise<void> {
  for (const statement of SCHEMA) {
    try {
      await driver.query(statement);
    } catch (error) {
      if (!ALREADY_EXISTS[errorCode(error)]) throw error;
    }
  }
}

// Kept on globalThis so dev-server reloads reuse one PGlite instance. Schema
// state lives per driver, so a driver that never saw the current SCHEMA
// (one created by older code under a running server) still gets migrated.
const store = globalThis as {
  __trackerDb?: Promise<Driver>;
  __trackerSchemas?: WeakMap<Driver, { key: string; ready: Promise<void> }>;
};
const SCHEMA_KEY = SCHEMA.join(";");

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  store.__trackerDb ??= connect().catch((error) => {
    store.__trackerDb = undefined;
    throw error;
  });
  const driver = await store.__trackerDb;
  const schemas = (store.__trackerSchemas ??= new WeakMap());
  let schema = schemas.get(driver);
  if (schema?.key !== SCHEMA_KEY) {
    const ready = migrate(driver).catch((error) => {
      schemas.delete(driver);
      throw error;
    });
    schema = { key: SCHEMA_KEY, ready };
    schemas.set(driver, schema);
  }
  await schema.ready;
  return (await driver.query(text, params)) as T[];
}
