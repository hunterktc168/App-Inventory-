# Application Inventory

Full-stack application register: track internal apps, their purpose and tech stack, with search, type/stack filters, stats, dark mode and print support. Converted from the original single-file HTML prototype.

## Stack

- **Backend:** Node.js 22+, dual database driver behind one interface
- **Persistence:** Hosted Postgres (Neon, Supabase, or any Postgres) when `POSTGRES_URL`/`DATABASE_URL` is set — used on Vercel; local SQLite file at `data/inventory.db` otherwise, for zero-config `npm start`
- **Frontend:** Static HTML/CSS/JS with Tailwind CSS v4, compiled with `@tailwindcss/cli` (no Play CDN)
- **Seeding:** The 12+ built-in entries in `server/builtin-data.json` are upserted (idempotent by id) on every start, on both drivers

## Run

```bash
npm install
npm start          # http://localhost:3000 — SQLite driver, no setup needed
```

Environment variables: `PORT` (default `3000`), `SQLITE_PATH` (default `data/inventory.db`), `POSTGRES_URL` / `DATABASE_URL` (switches to the Postgres driver).

## Deploy to Vercel

The API ships as Vercel serverless functions (`api/entries.js`, `api/entries/[id].js`) and the static frontend is served from `public/` (configured in `vercel.json`).

1. Create a Postgres database — a Neon database via the Vercel Postgres integration, or a Supabase project's connection string both work.
2. Import the repo into Vercel and set `POSTGRES_URL` in the project's environment variables.
3. Deploy. The table is created and built-in entries seeded automatically on the first request.

Local development against the hosted database (optional): set `POSTGRES_URL` before `npm start`.

## Tailwind build

The compiled stylesheet `public/tailwind.css` is committed so `npm start` works without a build step. If you change Tailwind classes in `public/index.html` or `public/app.js`, regenerate it:

```bash
npm run build          # one-off, minified
npm run build:watch    # rebuild on change while developing
```

The theme tokens (colors, fonts, `shadow-card`, class-based dark mode) are declared in `styles/tailwind.css` and map to the CSS variables defined in `public/styles.css`.

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/entries` | List all entries (built-in + custom) |
| POST | `/api/entries` | Create a custom entry `{ name, type, purpose, stack[] }` |
| DELETE | `/api/entries/:id` | Delete a custom entry (built-ins are protected) |

## Layout

```
api/
  entries.js            GET / POST /api/entries (Vercel function)
  entries/[id].js       DELETE /api/entries/:id (Vercel function)
lib/
  db.js                 Driver switch: Postgres when POSTGRES_URL is set, else SQLite
  db-postgres.js        Postgres driver (postgres.js, JSONB stack column)
  db-sqlite.js          Local SQLite driver (node:sqlite, for npm start)
  validate.js           Shared entry payload validation
server/
  index.js              Express dev server (same routes as the functions)
  builtin-data.json     Built-in inventory records
styles/
  tailwind.css          Tailwind v4 entry: theme tokens, dark-mode variant
public/
  index.html            Markup
  tailwind.css          Compiled Tailwind output (generated, committed)
  styles.css            Custom CSS (light/dark theme variables, print styles)
  app.js                Frontend logic, talks to the API
```

## Follow-ups

- The API is public-write; add auth (e.g., a shared token or Firebase ID-token check) if the deployment should not be openly writable.
