'use strict';

const { driver } = require('../../lib/db');

module.exports = async (req, res) => {
  try {
    if (req.method === 'DELETE') {
      const deleted = await driver.deleteEntry(req.query.id);
      if (!deleted) {
        return res.status(404).json({ error: 'Custom entry not found' });
      }
      return res.status(204).end();
    }

    res.setHeader('Allow', 'DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('[api/entries/:id]', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
