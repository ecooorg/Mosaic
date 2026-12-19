#!/usr/bin/env node
// Writes the external-search candidates (single rental listings only) from D1 to one HTML file.
// Usage: node scripts/immogr-candidates-export.mjs <output.html>   (env: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID)
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { nonRentalReason } from '../cloudflare/worker/immogr-leads.js';

const D1_ID = '0e863f76-7fc4-4a94-952b-9e133d583c07';
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const parse = (text) => { try { return JSON.parse(text || '{}'); } catch { return {}; } };

export function selectRentalCandidates(rows) {
  return rows.filter((row) => !['listing_inactive', 'sale_offer', 'catalogue_page'].includes(row.source_status)
    && !nonRentalReason(row.title, row.description, row.canonical_url));
}

export function renderCandidatesHtml(rows, generatedAt = new Date().toISOString()) {
  const items = selectRentalCandidates(rows).sort((a, b) => String(b.discovered_at).localeCompare(String(a.discovered_at)));
  const cards = items.map((row) => {
    const x = parse(row.extracted_json);
    const field = (label, value) => value ? '<p><strong>' + label + ':</strong> ' + esc(value) + '</p>' : '';
    return '<article class="card"><h2>' + esc(row.title) + '</h2>'
      + field('Locality', row.locality_id) + field('Address', x.address) + field('Rooms', x.rooms) + field('Area m2', x.areaSqm)
      + field('Price', x.priceText) + field('First found', String(row.discovered_at).slice(0, 10)) + field('Last seen', String(row.last_seen_at).slice(0, 10))
      + '<p><strong>Listing:</strong> <a href="' + esc(row.canonical_url) + '">' + esc(row.source_host) + '</a> (' + esc(row.source_status) + ', ' + esc(row.verification_status) + ')</p>'
      + field('Description', String(row.description || '').slice(0, 420)) + '</article>';
  });
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ImmoGR candidates</title>'
    + '<style>body{font:15px system-ui;margin:16px;background:#f6f7f9}.card{background:#fff;border:1px solid #d8dce2;border-radius:10px;padding:12px 16px;margin:12px 0}h2{font-size:17px;margin:0 0 8px}p{margin:4px 0}</style></head><body>'
    + '<h1>ImmoGR candidates: ' + items.length + '</h1><p>Unverified rental listings found by external search; check each original listing. Updated ' + esc(generatedAt) + '.</p>'
    + cards.join('\n') + '</body></html>\n';
}

async function main() {
  const [out] = process.argv.slice(2);
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
  if (!out || !token || !account) throw new Error('Usage: immogr-candidates-export.mjs <output.html>; CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required');
  const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + '/d1/database/' + D1_ID + '/query', {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ sql: 'SELECT * FROM immogr_discovery_leads', params: [] }),
  });
  const body = await response.json();
  if (!body.success) throw new Error('D1 query failed');
  const rows = body.result?.[0]?.results || [];
  writeFileSync(out, renderCandidatesHtml(rows));
  console.log('Wrote ' + selectRentalCandidates(rows).length + ' rental candidates of ' + rows.length + ' stored leads to ' + out);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e.message); process.exit(1); });
