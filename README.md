# Application Inventory

Full-stack application register: track internal apps, their purpose and tech stack, with search, type/stack filters, stats, dark mode and print support. Converted from the original single-file HTML prototype.

## Stack

- **Backend:** Node.js 22+, Express 5, SQLite (built-in `node:sqlite` — no native modules)
- **Frontend:** Static HTML/CSS/JS with Tailwind CSS v4, compiled with `@tailwindcss/cli` (no Play CDN)
- **Persistence:** SQLite database file at `data/inventory.db` (created and seeded automatically; the 12 built-in entries live in `server/builtin-data.json`)

## Run

```bash
npm install
npm start          # http://localhost:3000
```

Environment variables: `PORT` (default `3000`), `DB_PATH` (default `data/inventory.db`).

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
server/
  index.js            Express app + REST API
  db.js               SQLite setup, seeding, data access
  builtin-data.json   Built-in inventory records
styles/
  tailwind.css        Tailwind v4 entry: theme tokens, dark-mode variant
public/
  index.html          Markup
  tailwind.css        Compiled Tailwind output (generated, committed)
  styles.css          Custom CSS (light/dark theme variables, print styles)
  app.js              Frontend logic, talks to the API
```

## Follow-ups

- Entries are shared by everyone hitting the server; add auth if multi-user writes are a concern.
