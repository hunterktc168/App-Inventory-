'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.SQLITE_PATH || path.join(__dirname, '..', 'data', 'inventory.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    purpose TEXT NOT NULL,
    stack TEXT NOT NULL DEFAULT '[]',
    source TEXT NOT NULL DEFAULT 'custom' CHECK (source IN ('builtin', 'custom')),
    created_at TEXT NOT NULL
  );
`);

const builtinData = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'server', 'builtin-data.json'), 'utf8')
);

const seed = db.prepare(
  `INSERT OR IGNORE INTO entries (id, name, type, purpose, stack, source, created_at)
   VALUES (?, ?, ?, ?, ?, 'builtin', ?)`
);

const now = new Date().toISOString();
for (const entry of builtinData) {
  seed.run(entry.id, entry.name, entry.type, entry.purpose, JSON.stringify(entry.stack), now);
}

const rowToEntry = (row) => ({
  id: row.id,
  name: row.name,
  type: row.type,
  purpose: row.purpose,
  stack: JSON.parse(row.stack),
  custom: row.source === 'custom'
});

function listEntries() {
  return db
    .prepare('SELECT * FROM entries ORDER BY source DESC, created_at ASC, rowid ASC')
    .all()
    .map(rowToEntry);
}

function createEntry({ name, type, purpose, stack }) {
  const id =
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  db.prepare(
    `INSERT INTO entries (id, name, type, purpose, stack, source, created_at)
     VALUES (?, ?, ?, ?, ?, 'custom', ?)`
  ).run(id, name, type, purpose, JSON.stringify(stack), new Date().toISOString());
  return getEntry(id);
}

function getEntry(id) {
  const row = db.prepare('SELECT * FROM entries WHERE id = ?').get(id);
  return row ? rowToEntry(row) : null;
}

function deleteEntry(id) {
  const result = db.prepare(`DELETE FROM entries WHERE id = ? AND source = 'custom'`).run(id);
  return result.changes > 0;
}

async function ready() {}

module.exports = { listEntries, getEntry, createEntry, deleteEntry, ready, DB_PATH };
