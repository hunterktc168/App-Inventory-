'use strict';

const { driver } = require('../lib/db');
const { validateEntryPayload } = require('../lib/validate');

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      return res.status(200).json(await driver.listEntries());
    }

    if (req.method === 'POST') {
      const { errors, value } = validateEntryPayload(req.body);
      if (errors) return res.status(400).json({ errors });
      return res.status(201).json(await driver.createEntry(value));
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('[api/entries]', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
