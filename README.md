# Application Inventory

Full-stack application register: track internal apps, their purpose and tech stack, with search, type/stack filters, stats, dark mode and print support. Converted from the original single-file HTML prototype.

## Stack

- **Backend:** Node.js 22+, Express 5, SQLite (built-in `node:sqlite` — no native modules)
- **Frontend:** Static HTML/CSS/JS (Tailwind via CDN), served by the same Express process
- **Persistence:** SQLite database file at `data/inventory.db` (created and seeded automatically; the 12 built-in entries live in `server/builtin-data.json`)

## Run

```bash
npm install
npm start          # http://localhost:3000
```

Environment variables: `PORT` (default `3000`), `DB_PATH` (default `data/inventory.db`).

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
public/
  index.html          Markup (Tailwind via CDN, inline theme + tailwind config)
  styles.css          Custom CSS (light/dark theme variables)
  app.js              Frontend logic, talks to the API
```

## Follow-ups

- Replace the Tailwind Play CDN with a real build (`tailwindcss` CLI or Vite) before production use.
- Entries are shared by everyone hitting the server; add auth if multi-user writes are a concern.
