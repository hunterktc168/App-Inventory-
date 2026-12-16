# Application Inventory — Code Wiki

> Structured technical documentation for the **`app-inventory`** repository.
> Full-stack application register: track internal apps, their purpose and tech stack, with
> search, type/stack filters, stats, dark mode and print support.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Directory Layout](#3-directory-layout)
4. [Module Responsibilities](#4-module-responsibilities)
5. [Data Model](#5-data-model)
6. [Key Functions Reference](#6-key-functions-reference)
7. [API Reference](#7-api-reference)
8. [Frontend Behavior](#8-frontend-behavior)
9. [Dependency Relationships](#9-dependency-relationships)
10. [Configuration & Environment Variables](#10-configuration--environment-variables)
11. [Running the Project](#11-running-the-project)
12. [Deployment (Vercel)](#12-deployment-vercel)
13. [Notes, Constraints & Known Issues](#13-notes-constraints--known-issues)

---

## 1. Project Overview

| Attribute | Value |
| --- | --- |
| Package name | `app-inventory` |
| Version | `1.0.0` |
| Module system | CommonJS (`"type": "commonjs"`) |
| Main entry | `server/index.js` |
| Node runtime | `>=22.13.0` (required for the built-in `node:sqlite` module) |
| License | MIT |
| Purpose | A register of internal web apps / websites capturing **name**, **type**, **purpose** and **tech stack**, with a searchable, filterable, printable UI. |

The application is a small but complete **full-stack** project. It has a single data
model (`entry`) served through one HTTP API whose routes are exposed two ways:

- **Express dev server** (`server/index.js`) for local development (`npm start`).
- **Vercel serverless functions** (`api/entries.js`, `api/entries/[id].js`) for production.

A single **data-access layer** (`lib/db.js`) transparently selects one of two drivers —
**Postgres** (hosted) or **SQLite** (local file) — so the same route logic runs unchanged
in both environments. The frontend is a static, framework-free HTML/CSS/JS app compiled
with Tailwind CSS v4.

---

## 2. Architecture

High-level request flow:

```
                 ┌──────────────────────────────────────────────┐
                 │                Browser (SPA)                  │
                 │  public/index.html + app.js + styles.css      │
                 │  fetch() → /api/entries                       │
                 └───────────────────────┬──────────────────────┘
                                         │ HTTP/JSON
                 ┌───────────────────────▼──────────────────────┐
                 │              HTTP API layer                   │
                 │  Local:  server/index.js  (Express)           │
                 │  Prod:   api/entries.js, api/entries/[id].js  │
                 │          (Vercel serverless functions)        │
                 └───────────────────────┬──────────────────────┘
                                         │ require('../lib/db')
                 ┌───────────────────────▼──────────────────────┐
                 │        Data layer: lib/db.js (driver switch)  │
                 │  POSTGRES_URL / DATABASE_URL set?             │
                 │    yes → lib/db-postgres.js  (postgres.js)    │
                 │    no  → lib/db-sqlite.js    (node:sqlite)    │
                 └───────────────────────┬──────────────────────┘
                                         │ same interface
                 ┌───────────────────────▼──────────────────────┐
                 │  Persistence: entries table                   │
                 │  + server/builtin-data.json (seeded on start) │
                 └──────────────────────────────────────────────┘
```

**Key architectural properties**

- **Two runtimes, one interface.** The Express server and the serverless functions both
  `require('../lib/db')` and call the exact same methods (`listEntries`, `createEntry`,
  `deleteEntry`, `getEntry`, `ready`).
- **Driver abstraction.** [lib/db.js](file:///workspace/lib/db.js) picks the driver at
  module-load time based on environment variables; consumers never know which is active
  (except for a logged `isPostgres` flag).
- **Asymmetric drivers, symmetric API.** The SQLite driver is synchronous under the hood
  while the Postgres driver is async; both expose `async`-compatible methods so callers can
  uniformly `await` them.
- **Idempotent seeding.** Built-in records are upserted/inserted on every start-up
  (`ON CONFLICT DO NOTHING` for Postgres, `INSERT OR IGNORE` for SQLite), keyed by `id`.
- **Static frontend, no framework.** All UI logic is a single vanilla-JS file; styling is
  Tailwind v4 compiled to a committed stylesheet.

---

## 3. Directory Layout

```
app-inventory/
├── api/                     Vercel serverless functions (production API)
│   ├── entries.js           GET / POST  /api/entries
│   └── entries/[id].js      DELETE     /api/entries/:id
├── lib/                     Shared backend logic (used by BOTH runtimes)
│   ├── db.js                Driver switch (Postgres vs SQLite)
│   ├── db-postgres.js       Postgres driver (postgres.js, JSONB stack)
│   ├── db-sqlite.js         Local SQLite driver (node:sqlite)
│   └── validate.js          Entry payload validation + normalization
├── server/                  Local development server + seed data
│   ├── index.js             Express app (same routes as the functions)
│   └── builtin-data.json    Built-in inventory records (seed)
├── styles/
│   └── tailwind.css         Tailwind v4 source entry (theme tokens, dark variant)
├── public/                  Static frontend (served as-is)
│   ├── index.html           Markup (header, stats, filters, list, modal)
│   ├── app.js               All frontend logic (state, fetch, render, CMS, parser)
│   ├── styles.css           CSS variables (light/dark) + print styles
│   └── tailwind.css         Compiled Tailwind output (generated, committed)
├── .gitignore               Ignores node_modules/, data/, *.log, .env
├── package.json             Scripts, deps, Node engine constraint
├── package-lock.json        Locked dependency tree
├── vercel.json              outputDirectory: public
└── README.md                Human-facing quick start
```

---

## 4. Module Responsibilities

### 4.1 Backend / shared library

| File | Responsibility |
| --- | --- |
| [server/index.js](file:///workspace/server/index.js) | Express dev server. Mounts JSON body parsing, static file serving, the three API routes, a JSON-404 for unknown `/api/*` paths, and an HTML fallback (serves `index.html`) for all other paths. Starts listening on `PORT` (default 3000). |
| [api/entries.js](file:///workspace/api/entries.js) | Vercel serverless handler for `GET` (list) and `POST` (create); returns `405` with an `Allow` header for other methods. |
| [api/entries/[id].js](file:///workspace/api/entries/[id].js) | Vercel serverless handler for `DELETE` on a single entry; `405` for other methods. Reads the id from `req.query.id`. |
| [lib/db.js](file:///workspace/lib/db.js) | The driver switch. Chooses Postgres when `POSTGRES_URL` or `DATABASE_URL` is set, else SQLite. Exports `{ driver, isPostgres }`. |
| [lib/db-postgres.js](file:///workspace/lib/db-postgres.js) | Postgres driver backed by `postgres.js`. Owns table creation, lazy one-time `ready()` bootstrap, seeding, and CRUD. Stores `stack` as `JSONB`. |
| [lib/db-sqlite.js](file:///workspace/lib/db-sqlite.js) | Local SQLite driver backed by the built-in `node:sqlite` module. Synchronous CRUD, table creation + seeding at module load. Stores `stack` as a JSON text column. |
| [lib/validate.js](file:///workspace/lib/validate.js) | Pure validation/normalization of an entry payload. No DB or HTTP coupling. |

### 4.2 Frontend

| File | Responsibility |
| --- | --- |
| [public/index.html](file:///workspace/public/index.html) | Static markup: inline SVG icon sprite, header actions, hero, stat cards, type filters, sticky search bar, results list container, empty state, footer, toast, and the `<dialog>` "CMS" add-entry modal. Also runs a tiny inline script that applies the saved theme **before** paint (avoids flash). |
| [public/app.js](file:///workspace/public/app.js) | The entire client application: state, data fetching, rendering, filtering, search, theme, toast, stats animation, clipboard, print, keyboard shortcuts, Markdown parsing, and modal add/delete flows. |
| [public/styles.css](file:///workspace/public/styles.css) | CSS custom properties for the light and `.dark` themes, base resets, chip-active state, dialog/backdrop styles, reduced-motion handling, and `@media print` rules. |
| [public/tailwind.css](file:///workspace/public/tailwind.css) | Compiled Tailwind v4 output. **Generated** by the build script but committed so `npm start` needs no build step. |
| [styles/tailwind.css](file:///workspace/styles/tailwind.css) | The Tailwind **source** entry: `@import "tailwindcss"`, the class-based dark variant, and `@theme` tokens mapping Tailwind color/shadow utilities to the CSS variables in `styles.css`. |

---

## 5. Data Model

A single entity: **entry**. The table is identical in both drivers apart from the
`stack` column type and the timestamp representation.

| Column | Type (Postgres) | Type (SQLite) | Notes |
| --- | --- | --- | --- |
| `id` | `TEXT PRIMARY KEY` | `TEXT PRIMARY KEY` | Built-ins use `b1`…`b13`; custom ids are generated. |
| `name` | `TEXT NOT NULL` | `TEXT NOT NULL` | Required. |
| `type` | `TEXT NOT NULL` | `TEXT NOT NULL` | Required. |
| `purpose` | `TEXT NOT NULL` | `TEXT NOT NULL` | Required. |
| `stack` | `JSONB NOT NULL DEFAULT '[]'` | `TEXT NOT NULL DEFAULT '[]'` | Array of technology strings. |
| `source` | `TEXT NOT NULL DEFAULT 'custom' CHECK (source IN ('builtin','custom'))` | same | Distinguishes seeded vs user-created. |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | `TEXT NOT NULL` | SQLite stores an ISO string. |

**Row → API mapping** (`rowToEntry`, defined in both drivers):

```js
{
  id, name, type, purpose,
  stack: <parsed array>,          // JSONB already parsed in PG; JSON.parse in SQLite
  custom: row.source === 'custom' // exposed as a boolean to the client
}
```

The API contract exposes `custom` (not `source`) to the frontend.

**ID generation** (custom entries, both drivers):

```js
const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
// e.g. "m3k9x1a-a7bq2"
```

**Ordering.** Both drivers order by `source DESC, created_at ASC` and then a tiebreaker —
`id ASC` for Postgres, `rowid ASC` for SQLite. Because all built-ins are seeded with the
same timestamp, the tiebreaker keeps built-in ordering stable while still sorting all
built-ins before customs (`'custom' > 'builtin'` lexically, and `DESC`).

**Seed data.** [server/builtin-data.json](file:///workspace/server/builtin-data.json)
contains **13** built-in records (`b1`–`b13`), from "Kangaroo Bar" to "Mercator". Note the
README and the static hero text in `index.html` say "12"; the actual seed set is 13 and the
live stat chips are recomputed from the fetched data, so the UI self-corrects.

---

## 6. Key Functions Reference

### 6.1 Data layer — driver interface

Both drivers export the same shape:

```js
module.exports = { listEntries, getEntry, createEntry, deleteEntry, ready };
```

| Function | Signature | Behavior |
| --- | --- | --- |
| `listEntries()` | `() => Promise<Entry[]>` | Returns all entries, ordered built-ins first. |
| `getEntry(id)` | `(id) => Promise<Entry \| null>` | Single entry or `null`. Used internally by `createEntry` (SQLite) and available for reuse. |
| `createEntry(payload)` | `({name,type,purpose,stack}) => Promise<Entry>` | Generates an id, inserts as `source='custom'`, returns the stored entry. |
| `deleteEntry(id)` | `(id) => Promise<boolean>` | Deletes **only** rows with `source='custom'`; returns whether a row was removed (built-ins are protected). |
| `ready()` | `() => Promise<void>` | Bootstrap hook. Postgres uses it for lazy, cached table creation + seeding; SQLite is a no-op (work happens at module load). |

**Postgres specifics** (`lib/db-postgres.js`):
- Reads `POSTGRES_URL || DATABASE_URL`; **throws at load time** if neither is set.
- Connection pool: `postgres(CONNECTION_STRING, { max: 5 })`.
- `ready()` memoizes a promise so the `CREATE TABLE` + seed loop runs once per process;
  on failure the cached promise is reset so a later call retries.
- Every CRUD function `await ready()` first, then runs a tagged-template SQL query.
- `stack` is serialized with `JSON.stringify(...)::jsonb` on write.

**SQLite specifics** (`lib/db-sqlite.js`):
- DB path: `SQLITE_PATH` or `<repo>/data/inventory.db`; parent dir is created with
  `fs.mkdirSync(..., { recursive: true })`.
- Table creation and seeding run synchronously at module load (prepared `seed.run(...)` per
  built-in).
- `createEntry` inserts then calls `getEntry(id)` to return the canonical row.
- `deleteEntry` uses `result.changes > 0`.
- `ready()` is an empty async function for interface parity.
- Also exports `DB_PATH` for diagnostics.

### 6.2 Validation — `validateEntryPayload(body)`

Defined in [lib/validate.js](file:///workspace/lib/validate.js). Returns either
`{ errors: string[] }` or `{ value: {...} }`.

Rules:
- `name`, `type`, `purpose` must be non-empty strings (after trim).
- `stack`, if present, must be an array of strings.
- On success, strings are trimmed and `stack` entries are trimmed, empties removed, and
  the array defaults to `[]` when absent.

```js
// success
{ value: { name, type, purpose, stack: string[] } }
// failure
{ errors: ['name is required', ...] }
```

### 6.3 HTTP handlers

**Express** ([server/index.js](file:///workspace/server/index.js)):
- `express.json({ limit: '256kb' })` body cap; `x-powered-by` disabled.
- `express.static(public/)` serves the frontend.
- `GET /api/entries` → `driver.listEntries()`.
- `POST /api/entries` → validate, then `driver.createEntry(value)`, `201`.
- `DELETE /api/entries/:id` → `driver.deleteEntry()`, `204` or `404`.
- Catch-all: JSON `404` for `/api/*`, otherwise `sendFile(index.html)`.
- All handlers log errors and return a generic `500 { error: 'Internal server error' }`.

**Vercel functions**:
- [api/entries.js](file:///workspace/api/entries.js) switches on `req.method` (`GET`, `POST`,
  else `405` + `Allow: GET, POST`).
- [api/entries/[id].js](file:///workspace/api/entries/[id].js) handles `DELETE` only, reading
  the dynamic segment via `req.query.id` (Vercel convention), else `405` + `Allow: DELETE`.

### 6.4 Frontend — notable functions (`public/app.js`)

| Function | Purpose |
| --- | --- |
| `refreshData()` | `fetch('/api/entries')`, stores the JSON array in the module-level `DATA`, throws on non-OK. |
| `render()` | Filters `DATA` via `matches()`, rebuilds the list HTML with `cardHTML()`, toggles the empty state, and updates the result count. |
| `matches(entry)` | Applies the `state` (type, stack, free-text query) to decide inclusion. |
| `cardHTML(entry, index)` | Produces one entry card: index badge, name, custom badge, type, purpose, stack chips (with `+N more` expand), copy button, delete button (custom only). |
| `renderStats()` | Computes distinct tech, Next.js count and TypeScript count, then animates the four stat cards via `animateCount()`. |
| `animateCount(el, target)` | rAF ease-out counter; respects `prefers-reduced-motion`. |
| `renderTypeFilters()` / `syncTypeFilters()` | Build the type chips from `DATA` and reflect the active filter. |
| `renderStackFilter()` | Renders / clears the active stack filter pill. |
| `showToast(msg)` | Displays the transient toast (auto-hides after ~1.9s). |
| `copyText(text, msg)` | Robust copy: `navigator.clipboard` (secure context) with an off-screen `execCommand('copy')` fallback. |
| `openCms()` / `closeCms()` / `setCmsTab()` | Control the add-entry `<dialog>`, its tabs (paste / upload), and reset state. |
| `handleFile(file)` | Validates a dropped/browsed `.md` file and loads its text into the parser input. |
| `doParse()` | Runs `parseMarkdown()` and populates the editable preview fields. |
| `updateStackCount()` / `updateSubmitState()` | Keep the stack counter and the enabled/disabled state of the submit button in sync. |
| `parseMarkdown(text)` | Best-effort extractor for `name` (H1), `purpose` (Overview paragraph) and `stack` (table / tab / bullet forms), plus heuristic `type` detection. |
| `esc(s)` | HTML-escapes strings (`& < > " '`) before interpolation into templates. |

**Client state** (module-level): `DATA` (entries array) and
`state = { q, type, stack, expanded }`, where `expanded` is a `Set` of entry ids.

---

## 7. API Reference

| Method | Path | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/entries` | — | `200` `Entry[]` | `500` |
| `POST` | `/api/entries` | `{ name, type, purpose, stack? }` | `201` `Entry` | `400` `{ errors: string[] }`, `500` |
| `DELETE` | `/api/entries/:id` | — | `204` (empty) | `404` `{ error }`, `500` |

Entry shape:

```json
{
  "id": "m3k9x1a-a7bq2",
  "name": "My Tool",
  "type": "Web app",
  "purpose": "What it does",
  "stack": ["Next.js 15", "TypeScript"],
  "custom": true
}
```

Notes:
- `POST` validation errors are returned as an array under `errors`.
- `DELETE` on a built-in (or unknown) id yields `404 { error: 'Custom entry not found' }`
  because the delete is scoped to `source='custom'`.
- Unknown `/api/*` paths return `404 { error: 'Not found' }` (Express only); non-API paths
  fall back to serving `index.html`.

---

## 8. Frontend Behavior

- **Theme.** A saved `localStorage` key `inv-theme` (`"dark"`/`"light"`) is applied
  pre-paint by an inline script in `index.html`; the toggle flips the `.dark` class on
  `<html>` and persists the choice. Icons (`sun`/`moon`) swap via `syncThemeIcons()`.
- **Stats.** Four cards — applications, distinct stack entries, Next.js-based, TypeScript —
  recomputed from the live data on every render.
- **Filters & search.** Type chips (`All types` + distinct types) and a stack-filter pill
  (set by clicking a stack chip on a card). The search box matches across name, type,
  purpose and joined stack, case-insensitively. `/` focuses search; `Escape` clears it.
- **Cards.** Stack chips are clickable filters; long stacks collapse behind `+N more`;
  custom cards expose a delete action; every card has a "copy as Markdown row" action.
- **Bulk actions.** `Copy table` copies a full Markdown table; `Reset custom entries`
  deletes all custom entries in parallel (`Promise.all`).
- **Print.** `printBtn` calls `window.print()` (with a try/catch + toast fallback); the
  `@media print` block flattens colors and hides `.no-print` elements.
- **Add entry (CMS modal).** A `<dialog>` supporting *Paste text* or *Upload/drop .md*,
  then a **Parse** step that fills editable Name/Type/Purpose/Stack fields, then **Add
  entry** (`POST /api/entries`). Keyboard shortcut `n` opens it.
- **XSS safety.** All user-derived strings rendered into templates pass through `esc()`.

---

## 9. Dependency Relationships

**Runtime dependencies** (`package.json`):

| Package | Version | Used by | Purpose |
| --- | --- | --- | --- |
| `express` | `^5.3.0` | `server/index.js` | Local dev HTTP server, static hosting, JSON body parsing. |
| `postgres` | `^4.3.0` | `lib/db-postgres.js` | Postgres client (supports both default and named export shapes via `postgresModule.default ?? postgresModule`). |

**Dev dependencies**:

| Package | Version | Purpose |
| --- | --- | --- |
| `tailwindcss` | `^4.3.5` | Utility framework. |
| `@tailwindcss/cli` | `^4.3.5` | Builds `styles/tailwind.css` → `public/tailwind.css`. |

**Node built-ins** (no install): `node:path`, `node:fs`, `node:sqlite`
(`DatabaseSync`), `node:http` (via Express).

**Internal require graph:**

```
server/index.js ─┬─> lib/db.js ─┬─> lib/db-postgres.js ─> postgres (+ server/builtin-data.json)
                 │              └─> lib/db-sqlite.js   ─> node:sqlite (+ server/builtin-data.json)
                 └─> lib/validate.js

api/entries.js      ─┬─> lib/db.js  (→ driver)
                     └─> lib/validate.js
api/entries/[id].js ───> lib/db.js  (→ driver)

public/index.html ──> public/app.js ──> fetch('/api/entries')
                  └─> public/tailwind.css, public/styles.css
styles/tailwind.css ─(build)─> public/tailwind.css
```

Note: both `express` and the serverless functions share `lib/`, so there is exactly one
implementation of validation and data access.

---

## 10. Configuration & Environment Variables

| Variable | Default | Effect |
| --- | --- | --- |
| `PORT` | `3000` | Express listen port (local server only). |
| `SQLITE_PATH` | `data/inventory.db` | SQLite file path; parent dir is auto-created. |
| `POSTGRES_URL` / `DATABASE_URL` | — | If set, selects the Postgres driver; otherwise SQLite. `POSTGRES_URL` takes precedence. |

`sqlite` also exports `DB_PATH` (resolved path) for diagnostics.

---

## 11. Running the Project

### Prerequisites
- Node.js **>= 22.13.0** (the SQLite driver uses the built-in `node:sqlite` module).

### Local (zero-config, SQLite)

```bash
npm install
npm start        # http://localhost:3000  (SQLite at data/inventory.db)
```

Optional watch mode:

```bash
npm run dev      # node --watch server/index.js
```

### Local against a hosted Postgres (optional)

```bash
POSTGRES_URL="postgres://user:pass@host/db" npm start
```

### Tailwind stylesheet

The compiled `public/tailwind.css` is committed, so `npm start` works without building.
Regenerate it after changing Tailwind classes in `index.html` or `app.js`:

```bash
npm run build         # one-off, minified
npm run build:watch   # rebuild on change while developing
```

### Available npm scripts

| Script | Command | Description |
| --- | --- | --- |
| `start` | `node server/index.js` | Start the Express + SQLite server. |
| `dev` | `node --watch server/index.js` | Same, with auto-restart. |
| `build` | `tailwindcss -i styles/tailwind.css -o public/tailwind.css --minify` | Build the stylesheet. |
| `build:watch` | `tailwindcss ... --watch` | Rebuild on change. |

---

## 12. Deployment (Vercel)

Configured by [vercel.json](file:///workspace/vercel.json) (`outputDirectory: public`).

1. Provision a Postgres database (Neon via Vercel Postgres, Supabase, or any Postgres).
2. Import the repo into Vercel and set **`POSTGRES_URL`** in the project environment.
3. Deploy. The API runs as serverless functions
   ([api/entries.js](file:///workspace/api/entries.js), [api/entries/[id].js](file:///workspace/api/entries/[id].js));
   the table is created and built-ins seeded on the first request via `ready()`.

On Vercel the SQLite driver is **not** used (no persistent filesystem); Postgres is
required, since `lib/db-postgres.js` throws if no connection string is present.

---

## 13. Notes, Constraints & Known Issues

- **Public, unauthenticated writes.** The API allows anyone to create and delete custom
  entries. The README lists adding auth (shared token or Firebase ID-token check) as a
  follow-up. Deletions are scoped to `source='custom'`, so built-ins cannot be removed via
  the API.
- **Stale "12" references.** The README and the hero text in `index.html` mention "12"
  applications; the seed file actually contains **13** (`b1`–`b13`). Live stat chips are
  derived from fetched data, so only static copy is affected.
- **Misleading footer copy.** `index.html` states "Custom entries persist in this browser
  (localStorage)", but persistence is server-side (SQLite/Postgres via the API); only the
  theme (`inv-theme`) is stored in `localStorage`.
- **Sync vs async drivers.** The SQLite driver is synchronous; callers must still `await`
  its methods to stay compatible with the async Postgres driver. `ready()` exists purely
  for interface parity on SQLite.
- **Best-effort Markdown parser.** `parseMarkdown()` uses header/type heuristics and may
  misclassify; the UI always presents parsed values in editable fields for correction.
- **`data/` and `.env` are git-ignored**, so the local SQLite DB and secrets are never
  committed.
- **No automated tests** exist in the repo.
```
