'use strict';

/**
 * routes/seo.js
 * ---------------------------------------------------------------------------
 * Dynamic SEO endpoints.
 *   GET /sitemap.xml  — indexable public pages + optional certificate verify URLs
 *   GET /robots.txt   — served from public/ (static), this route only handles sitemap
 *
 * Sitemap config:
 *   - Base URL from CLIENT_URL env (fallback: https://medquest-ai.onrender.com)
 *   - Public pages are hardcoded here; if you add more public pages, add them here
 *   - Certificate verify URLs are excluded by default (thin content risk)
 *   - Set SITEMAP_INCLUDE_CERTIFICATES=true to include them (capped at 5,000)
 * ---------------------------------------------------------------------------
 */

const express = require('express');
const appConfig = require('../config/app');

const router = express.Router();

const BASE_URL = String(appConfig.urls.client || 'https://medquest-ai.onrender.com').replace(/\/$/, '');
const INCLUDE_CERTS = String(process.env.SITEMAP_INCLUDE_CERTIFICATES || '').toLowerCase() === 'true';
const MAX_CERT_URLS = 5000;

const PUBLIC_PAGES = [
  { path: '/',         changefreq: 'weekly',  priority: 1.0 },
  { path: '/about',    changefreq: 'monthly', priority: 0.7 },
  { path: '/features', changefreq: 'monthly', priority: 0.7 },
];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

router.get('/sitemap.xml', async (req, res) => {
  try {
    let entries = PUBLIC_PAGES.map((p) => ({
      loc: BASE_URL + p.path,
      lastmod: todayIso(),
      changefreq: p.changefreq,
      priority: p.priority.toFixed(1),
    }));

    // Optionally include certificate verification URLs
    if (INCLUDE_CERTS) {
      try {
        const Certificate = require('../models/Certificate');
        const certs = await Certificate.find({ status: 'valid' })
          .sort({ issuedAt: -1 })
          .limit(MAX_CERT_URLS)
          .select('certificateId updatedAt')
          .lean();

        for (const c of certs) {
          entries.push({
            loc: BASE_URL + '/verify/' + encodeURIComponent(c.certificateId),
            lastmod: (c.updatedAt || new Date()).toISOString().slice(0, 10),
            changefreq: 'yearly',
            priority: '0.4',
          });
        }
      } catch (err) {
        console.error('[sitemap] failed to load certificates:', err.message);
      }
    }

    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      entries.map((e) =>
        '  <url>\n' +
        '    <loc>' + escapeXml(e.loc) + '</loc>\n' +
        '    <lastmod>' + e.lastmod + '</lastmod>\n' +
        '    <changefreq>' + e.changefreq + '</changefreq>\n' +
        '    <priority>' + e.priority + '</priority>\n' +
        '  </url>'
      ).join('\n') +
      '\n</urlset>\n';

    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  } catch (err) {
    res.status(500).type('text/plain').send('Sitemap generation failed');
  }
});

function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

module.exports = router;