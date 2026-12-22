// Storage. One SQLite file; every state change and its event commit together.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const MIGRATIONS = [`
CREATE TABLE departments (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, building TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0, monthly_tokens INTEGER NOT NULL DEFAULT 0);
CREATE TABLE employees (
  id TEXT PRIMARY KEY, profile TEXT NOT NULL UNIQUE, name TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
  department_id TEXT NOT NULL REFERENCES departments(id),
  reports_to TEXT REFERENCES employees(id),             -- NULL reports to the owner
  checked_by TEXT REFERENCES employees(id),             -- who checks their work before it counts as done
  trust TEXT NOT NULL DEFAULT 'standard' CHECK (trust IN ('close','standard','free')),
  about TEXT NOT NULL DEFAULT '', workflow TEXT NOT NULL DEFAULT '[]',   -- steps: [{"do": text, "ask": stop for the owner's OK}]
  model TEXT NOT NULL DEFAULT '', provider TEXT NOT NULL DEFAULT '', effort TEXT NOT NULL DEFAULT '',
  backup_model TEXT NOT NULL DEFAULT '', backup_provider TEXT NOT NULL DEFAULT '',   -- used when a turn on the usual model fails
  tools TEXT NOT NULL DEFAULT 'null',                   -- Hermes tool groups they may use, or null for its defaults
  skills TEXT NOT NULL DEFAULT '[]', hours TEXT NOT NULL DEFAULT 'null',             -- {"days":[1,2],"from":"09:00","to":"17:00"}, or null for any time
  monthly_tokens INTEGER NOT NULL DEFAULT 0,            -- 0 means no limit
  appearance TEXT NOT NULL DEFAULT '{}',
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active','paused','fired')), pause_reason TEXT NOT NULL DEFAULT '',
  setup TEXT NOT NULL DEFAULT 'pending' CHECK (setup IN ('pending','connecting','ready','error')), setup_error TEXT NOT NULL DEFAULT '',
  joined INTEGER NOT NULL DEFAULT 0,                    -- Hermes has connected to their tools at least once
  api_key TEXT NOT NULL, tool_token TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL);
CREATE TABLE employee_versions (id INTEGER PRIMARY KEY, employee_id TEXT NOT NULL REFERENCES employees(id), settings TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE goals (
  id TEXT PRIMARY KEY, parent_id TEXT REFERENCES goals(id), title TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', target TEXT NOT NULL DEFAULT '',
  lead_id TEXT REFERENCES employees(id), due INTEGER, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','done','dropped')), created_at INTEGER NOT NULL);
CREATE TABLE routines (
  id TEXT PRIMARY KEY, assignee_id TEXT NOT NULL REFERENCES employees(id), title TEXT NOT NULL, brief TEXT NOT NULL DEFAULT '', done_when TEXT NOT NULL DEFAULT '',
  goal_id TEXT REFERENCES goals(id), max_tokens INTEGER NOT NULL DEFAULT 0,
  starts_on TEXT NOT NULL CHECK (starts_on IN ('schedule','hook','after','manual')), days TEXT NOT NULL DEFAULT '[]', time TEXT NOT NULL DEFAULT '',
  after_id TEXT REFERENCES routines(id), hook TEXT NOT NULL UNIQUE, enabled INTEGER NOT NULL DEFAULT 1, next_at INTEGER);
CREATE TABLE tryouts (id TEXT PRIMARY KEY, title TEXT NOT NULL, brief TEXT NOT NULL DEFAULT '', judge_id TEXT REFERENCES employees(id), parent_id TEXT, winner_id TEXT, created_at INTEGER NOT NULL);
CREATE TABLE assignments (
  id TEXT PRIMARY KEY, root_id TEXT NOT NULL, parent_id TEXT REFERENCES assignments(id), assignee_id TEXT NOT NULL REFERENCES employees(id),
  created_by TEXT REFERENCES employees(id),             -- NULL is the owner
  kind TEXT NOT NULL DEFAULT 'work' CHECK (kind IN ('work','chat','meeting','turn','consult','tryout')),
  routine_id TEXT, goal_id TEXT REFERENCES goals(id), tryout_id TEXT REFERENCES tryouts(id),
  title TEXT NOT NULL, brief TEXT NOT NULL DEFAULT '', done_when TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]', priority INTEGER NOT NULL DEFAULT 0,
  due INTEGER, late INTEGER NOT NULL DEFAULT 0, override TEXT,   -- a model for this work only
  max_tokens INTEGER NOT NULL DEFAULT 0,                -- on the top assignment, for everything beneath it; 0 means no limit
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','waiting','blocked','review','done','failed','cancelled')),
  needs TEXT NOT NULL DEFAULT '' CHECK (needs IN ('','question','plan','signoff','budget')),   -- why it is blocked
  question TEXT, escalated INTEGER NOT NULL DEFAULT 0,  -- the owner, not a manager, has to answer
  plan TEXT, plan_ok INTEGER NOT NULL DEFAULT 0,
  paused_check INTEGER NOT NULL DEFAULT 0,              -- stopped for its token limit while being checked
  steps TEXT, step INTEGER NOT NULL DEFAULT 0, nudged INTEGER NOT NULL DEFAULT 0,
  checker_id TEXT REFERENCES employees(id), checks INTEGER NOT NULL DEFAULT 0,
  checked TEXT NOT NULL DEFAULT '' CHECK (checked IN ('','passed','disputed','unchecked')),
  rating INTEGER, feedback TEXT NOT NULL DEFAULT '',
  result TEXT, error TEXT, attempts INTEGER NOT NULL DEFAULT 0, not_before INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX assignments_root ON assignments(root_id);
CREATE INDEX assignments_ready ON assignments(status, assignee_id, priority DESC, created_at);
CREATE INDEX assignments_parent ON assignments(parent_id);
CREATE TABLE links (assignment_id TEXT NOT NULL REFERENCES assignments(id), after_id TEXT NOT NULL REFERENCES assignments(id), PRIMARY KEY (assignment_id, after_id));
CREATE INDEX links_after ON links(after_id);
CREATE TABLE messages (
  id INTEGER PRIMARY KEY, assignment_id TEXT NOT NULL REFERENCES assignments(id), author_id TEXT REFERENCES employees(id),
  kind TEXT NOT NULL CHECK (kind IN ('note','update','question','answer','report','changes','system')),
  about_id TEXT REFERENCES assignments(id), body TEXT NOT NULL, run_id TEXT,  -- run that delivered it to the assignee
  created_at INTEGER NOT NULL);
CREATE INDEX messages_assignment ON messages(assignment_id, id);
CREATE TABLE runs (
  id TEXT PRIMARY KEY, assignment_id TEXT NOT NULL REFERENCES assignments(id), employee_id TEXT NOT NULL REFERENCES employees(id),
  kind TEXT NOT NULL DEFAULT 'work' CHECK (kind IN ('work','check')), verdict TEXT CHECK (verdict IN ('pass','fix')), notes TEXT,
  remote_id TEXT, request TEXT NOT NULL,                -- exact request, so a retry after a crash is the same run
  status TEXT NOT NULL CHECK (status IN ('starting','running','approval','stopping','completed','failed','cancelled')),
  stop_reason TEXT, output TEXT NOT NULL DEFAULT '', error TEXT, input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0, model TEXT NOT NULL DEFAULT '',
  started_at INTEGER NOT NULL, seen_at INTEGER NOT NULL, ended_at INTEGER);
CREATE UNIQUE INDEX one_live_run ON runs(employee_id) WHERE ended_at IS NULL;  -- an employee does one thing at a time
CREATE INDEX runs_assignment ON runs(assignment_id, started_at);
CREATE INDEX runs_month ON runs(employee_id, started_at);
CREATE TABLE library (id TEXT PRIMARY KEY, title TEXT NOT NULL UNIQUE COLLATE NOCASE, body TEXT NOT NULL, author_id TEXT REFERENCES employees(id), assignment_id TEXT, updated_at INTEGER NOT NULL);
CREATE TABLE skills (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, when_to TEXT NOT NULL DEFAULT '', body TEXT NOT NULL);
CREATE TABLE lessons (id INTEGER PRIMARY KEY, employee_id TEXT NOT NULL REFERENCES employees(id), body TEXT NOT NULL, author TEXT NOT NULL CHECK (author IN ('owner','self','manager')), assignment_id TEXT, at INTEGER NOT NULL);
CREATE TABLE files (id TEXT PRIMARY KEY, root_id TEXT NOT NULL, assignment_id TEXT NOT NULL REFERENCES assignments(id), author_id TEXT NOT NULL REFERENCES employees(id), name TEXT NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE (root_id, name, version));
CREATE TABLE suggestions (
  id TEXT PRIMARY KEY, employee_id TEXT NOT NULL REFERENCES employees(id), assignment_id TEXT NOT NULL REFERENCES assignments(id), kind TEXT NOT NULL CHECK (kind IN ('hire','change','skill')),
  about_id TEXT REFERENCES employees(id), why TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','declined')), at INTEGER NOT NULL);
CREATE TABLE approvals (
  id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id), employee_id TEXT NOT NULL REFERENCES employees(id),
  assignment_id TEXT NOT NULL REFERENCES assignments(id), prompt_id TEXT NOT NULL, generation INTEGER NOT NULL,
  command TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','allowed','denied','expired')),
  created_at INTEGER NOT NULL, decided_at INTEGER, UNIQUE (run_id, prompt_id));
CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, employee_id TEXT, assignment_id TEXT, data TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX events_assignment ON events(assignment_id, id);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`, `
CREATE TABLE connections (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, kind TEXT NOT NULL CHECK (kind IN ('a2a','langgraph','chat')), url TEXT NOT NULL, agent TEXT NOT NULL DEFAULT '', key TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
ALTER TABLE employees ADD COLUMN connection_id TEXT REFERENCES connections(id);   -- NULL works on Hermes
ALTER TABLE runs ADD COLUMN connection_id TEXT;         -- where this run was sent
CREATE TABLE outside_memory (key TEXT PRIMARY KEY, value TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE waiting_events (                           -- what set off an automation, waiting its turn until assignment_id is filled in
  id INTEGER PRIMARY KEY AUTOINCREMENT, routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE, source TEXT NOT NULL CHECK (source IN ('hook','after')),
  key TEXT, body TEXT NOT NULL, at INTEGER NOT NULL, assignment_id TEXT REFERENCES assignments(id));
CREATE INDEX waiting_next ON waiting_events(routine_id, assignment_id, id);
CREATE UNIQUE INDEX waiting_once ON waiting_events(routine_id, key) WHERE key IS NOT NULL;
CREATE TABLE library_versions (                         -- every text a page has had, the current one included
  id INTEGER PRIMARY KEY AUTOINCREMENT, page_id TEXT NOT NULL, number INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, author_id TEXT REFERENCES employees(id), assignment_id TEXT, undid TEXT, at INTEGER NOT NULL);
CREATE INDEX library_versions_page ON library_versions(page_id, id);
INSERT INTO library_versions(page_id,number,title,body,author_id,assignment_id,at) SELECT id,1,title,body,author_id,assignment_id,updated_at FROM library ORDER BY updated_at;
ALTER TABLE files ADD COLUMN withdrawn INTEGER NOT NULL DEFAULT 0;   -- taken back when its job was undone
`, `
ALTER TABLE runs ADD COLUMN steps INTEGER NOT NULL DEFAULT 0;           -- tools started in this turn
ALTER TABLE runs ADD COLUMN waited INTEGER NOT NULL DEFAULT 0;          -- milliseconds not spent working: before it started, and waiting for the owner
ALTER TABLE runs ADD COLUMN waiting_since INTEGER;                      -- set while it waits for the owner
UPDATE employees SET setup='pending' WHERE setup='ready' AND connection_id IS NULL AND state<>'fired';   -- so Hermes is told what waits for the owner
`, `
-- People work on their own unless the owner says otherwise, so what used to be the usual setting goes.
UPDATE employees SET trust='free' WHERE trust='standard';
UPDATE settings SET value=json_remove(value,'$.askFirst','$.holdSkills') WHERE key='company';
UPDATE employees SET setup='pending' WHERE setup='ready' AND connection_id IS NULL AND state<>'fired';
`, `
UPDATE employees SET setup='pending' WHERE setup='ready' AND connection_id IS NULL AND state<>'fired';   -- so Hermes stops bringing every dangerous command to the owner
`, `
ALTER TABLE events ADD COLUMN actor TEXT;               -- 'owner', or the name on a helper's key; empty for what the company and its people did themselves
CREATE TABLE access (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, hash TEXT NOT NULL UNIQUE, enabled INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, used_at INTEGER);
`];

export type Row = Record<string, any>;

export class Db {
  readonly raw: DatabaseSync;
  private depth = 0;
  closed = false;
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.raw = new DatabaseSync(path);
    if (path !== ':memory:') chmodSync(path, 0o600);    // holds the employees' keys
    this.raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
    const from = Number(this.get('PRAGMA user_version')!.user_version);
    if (from > MIGRATIONS.length) throw new Error('This database was written by a newer version of the company server.');
    if (from && from < MIGRATIONS.length && path !== ':memory:') this.copyTo(`${path}.before-update-${from}-${Date.now()}`);   // an older version can't open it afterwards
    for (let v = from; v < MIGRATIONS.length; v++) this.tx(() => { this.raw.exec(MIGRATIONS[v]); this.raw.exec(`PRAGMA user_version=${v + 1}`); });
  }
  all(sql: string, ...args: SQLInputValue[]): Row[] { return this.raw.prepare(sql).all(...args) as Row[]; }
  get(sql: string, ...args: SQLInputValue[]): Row | undefined { return this.raw.prepare(sql).get(...args) as Row | undefined; }
  run(sql: string, ...args: SQLInputValue[]) { return this.raw.prepare(sql).run(...args); }
  /** Nested calls join the outer transaction. */
  tx<T>(fn: () => T): T {
    if (this.depth) return fn();
    this.raw.exec('BEGIN IMMEDIATE'); this.depth++;
    try { const out = fn(); this.raw.exec('COMMIT'); return out; }
    catch (e) { this.raw.exec('ROLLBACK'); throw e; }
    finally { this.depth--; }
  }
  /** A complete copy, safe to take while everything is running. */
  copyTo(path: string) { this.raw.prepare('VACUUM INTO ?').run(path); chmodSync(path, 0o600); }
  close() { this.closed = true; this.raw.close(); }
}
