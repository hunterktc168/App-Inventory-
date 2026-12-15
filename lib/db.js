'use strict';

/**
 * Data layer with two drivers behind one interface:
 *  - Postgres (Neon, Supabase, or any Postgres) when POSTGRES_URL / DATABASE_URL is set
 *    — used on Vercel and other hosts with no persistent filesystem.
 *  - Local SQLite file otherwise — zero-config `npm start` development.
 */

const POSTGRES_URL = process.env.POSTGRES_URL || process.env.DATABASE_URL;

const driver = POSTGRES_URL ? require('./db-postgres') : require('./db-sqlite');

module.exports = { driver, isPostgres: Boolean(POSTGRES_URL) };
