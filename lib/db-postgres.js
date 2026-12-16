'use strict';

const fs = require('node:fs');
const path = require('node:path');
const postgresModule = require('postgres');
const postgres = postgresModule.default ?? postgresModule;

const CONNECTION_STRING =
  process.env.POSTGRES_URL || process.env.DATABASE_URL;

if (!CONNECTION_STRING) {
  throw new Error(
    'POSTGRES_URL (or DATABASE_URL) is required for the Postgres driver'
  );
}

const sql = postgres(CONNECTION_STRING, { max: 5 });

const builtinData = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'server', 'builtin-data.json'), 'utf8')
);

const rowToEntry = (row) => ({
  id: row.id,
  name: row.name,
  type: row.type,
  purpose: row.purpose,
  stack: typeof row.stack === 'string' ? JSON.parse(row.stack) : row.stack,
  custom: row.source === 'custom'
});

let readyPromise = null;

function ready() {
  if (!readyPromise) {
    readyPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS entries (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          purpose TEXT NOT NULL,
          stack JSONB NOT NULL DEFAULT '[]',
          source TEXT NOT NULL DEFAULT 'custom' CHECK (source IN ('builtin', 'custom')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      const now = new Date();
      for (const entry of builtinData) {
        await sql`
          INSERT INTO entries (id, name, type, purpose, stack, source, created_at)
          VALUES (${entry.id}, ${entry.name}, ${entry.type}, ${entry.purpose},
                  ${JSON.stringify(entry.stack)}::jsonb, 'builtin', ${now})
          ON CONFLICT (id) DO NOTHING
        `;
      }
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

async function listEntries() {
  await ready();
  const rows = await sql`
    SELECT * FROM entries
    ORDER BY source DESC, created_at ASC, id ASC
  `;
  return rows.map(rowToEntry);
}

async function createEntry({ name, type, purpose, stack }) {
  await ready();
  const id =
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  const [row] = await sql`
    INSERT INTO entries (id, name, type, purpose, stack, source, created_at)
    VALUES (${id}, ${name}, ${type}, ${purpose}, ${JSON.stringify(stack)}::jsonb,
            'custom', ${new Date()})
    RETURNING *
  `;
  return rowToEntry(row);
}

async function getEntry(id) {
  await ready();
  const [row] = await sql`SELECT * FROM entries WHERE id = ${id}`;
  return row ? rowToEntry(row) : null;
}

async function deleteEntry(id) {
  await ready();
  const rows = await sql`
    DELETE FROM entries WHERE id = ${id} AND source = 'custom' RETURNING id
  `;
  return rows.length > 0;
}

module.exports = { listEntries, getEntry, createEntry, deleteEntry, ready };
