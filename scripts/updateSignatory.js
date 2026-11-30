'use strict';

/**
 * scripts/updateSignatory.js
 * One-time migration: set signatory to "Kelvin Ikpeni" on all existing certificates.
 * Safe to re-run. Existing PDFs regenerate on download — no stale files.
 */

require('../config/app');
const { connectDB, closeDb } = require('../config/database');
const Certificate = require('../models/Certificate');

(async () => {
  await connectDB();

  const before = await Certificate.countDocuments({ signatory: { $ne: 'Kelvin Ikpeni' } });
  const total = await Certificate.countDocuments({});
  console.log(`Certificates in DB: ${total}`);
  console.log(`Needing update: ${before}`);

  const res = await Certificate.updateMany(
    { signatory: { $ne: 'Kelvin Ikpeni' } },
    { $set: { signatory: 'Kelvin Ikpeni' } }
  );

  console.log(`Updated: ${res.modifiedCount}`);
  const after = await Certificate.countDocuments({ signatory: 'Kelvin Ikpeni' });
  console.log(`Certificates now signed by Kelvin Ikpeni: ${after}/${total}`);

  await closeDb();
  process.exit(0);
})().catch((err) => { console.error('Migration failed:', err); process.exit(1); });