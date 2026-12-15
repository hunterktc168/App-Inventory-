'use strict';

const path = require('node:path');
const express = require('express');
const { listEntries, createEntry, deleteEntry, DB_PATH } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/entries', (req, res) => {
  res.json(listEntries());
});

app.post('/api/entries', (req, res) => {
  const { name, type, purpose, stack } = req.body ?? {};
  const errors = [];
  if (typeof name !== 'string' || !name.trim()) errors.push('name is required');
  if (typeof type !== 'string' || !type.trim()) errors.push('type is required');
  if (typeof purpose !== 'string' || !purpose.trim()) errors.push('purpose is required');
  if (stack !== undefined && !Array.isArray(stack)) errors.push('stack must be an array of strings');
  if (Array.isArray(stack) && stack.some((s) => typeof s !== 'string')) {
    errors.push('stack must contain only strings');
  }
  if (errors.length) return res.status(400).json({ errors });

  const entry = createEntry({
    name: name.trim(),
    type: type.trim(),
    purpose: purpose.trim(),
    stack: (stack ?? []).map((s) => s.trim()).filter(Boolean)
  });
  res.status(201).json(entry);
});

app.delete('/api/entries/:id', (req, res) => {
  const deleted = deleteEntry(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Custom entry not found' });
  }
  res.status(204).end();
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.status(404).sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Inventory app listening on http://localhost:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
});
