'use strict';

const path = require('node:path');
const express = require('express');
const { driver, isPostgres } = require('../lib/db');
const { validateEntryPayload } = require('../lib/validate');

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/entries', async (req, res) => {
  try {
    res.json(await driver.listEntries());
  } catch (err) {
    console.error('[api/entries]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/entries', async (req, res) => {
  const { errors, value } = validateEntryPayload(req.body);
  if (errors) return res.status(400).json({ errors });
  try {
    res.status(201).json(await driver.createEntry(value));
  } catch (err) {
    console.error('[api/entries]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/entries/:id', async (req, res) => {
  try {
    const deleted = await driver.deleteEntry(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Custom entry not found' });
    }
    res.status(204).end();
  } catch (err) {
    console.error('[api/entries/:id]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.status(404).sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Inventory app listening on http://localhost:${PORT}`);
  console.log(`Database driver: ${isPostgres ? 'postgres' : 'sqlite'}`);
});
