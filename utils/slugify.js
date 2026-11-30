'use strict';

/**
 * utils/slugify.js
 * ---------------------------------------------------------------------------
 * Convert a human-readable name to a URL-safe slug.
 *
 * Rules:
 *   - lowercase
 *   - non-alphanumeric -> dash
 *   - collapse repeated dashes
 *   - trim leading/trailing dashes
 *   - max length 80
 *
 * Example: "Obstetrics & Gynaecology" -> "obstetrics-gynaecology"
 * ---------------------------------------------------------------------------
 */

function slugify(str) {
  if (typeof str !== 'string') return '';
  return str
    .toString()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')     // strip accents
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Generate a slug that is unique among `existingSlugs` (array of strings).
 * Appends -2, -3, ... until free.
 * @param {string} base
 * @param {string[]} existingSlugs
 * @returns {string}
 */
function uniqueSlug(base, existingSlugs) {
  const root = slugify(base) || 'item';
  if (!existingSlugs.includes(root)) return root;
  let n = 2;
  while (existingSlugs.includes(`${root}-${n}`)) n += 1;
  return `${root}-${n}`;
}

module.exports = { slugify, uniqueSlug };