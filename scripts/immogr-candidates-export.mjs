#!/usr/bin/env node
// Writes the external-search candidates (single rental listings only) from D1 to one HTML file.
// Usage: node scripts/immogr-candidates-export.mjs <output.html>   (env: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID)
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { nonRentalReason, leadRowToCard } from '../cloudflare/worker/immogr-leads.js';
import { renderPropertyCardsHtml } from '../src/immogr/property-display-model.ts';
import { IMMOGR_LOCALITIES } from '../server/immogr/localities.ts';
const localityNames = new Map(IMMOGR_LOCALITIES.map((item) => [item.id, item.name]));

const D1_ID = '0e863f76-7fc4-4a94-952b-9e133d583c07';

export function selectRentalCandidates(rows) {
  return rows.filter((row) => !['listing_inactive', 'sale_offer', 'catalogue_page'].includes(row.source_status)
    && !nonRentalReason(row.title, row.description, row.canonical_url));
}

/** Same card layout and fields as the registry view (data/immogr-properties-compact.html). */
export function renderCandidatesHtml(rows) {
  const cards = selectRentalCandidates(rows).sort((a, b) => String(b.discovered_at).localeCompare(String(a.discovered_at))).map(leadRowToCard);
  return renderPropertyCardsHtml(cards.map((card) => ({ ...card, locality: localityNames.get(card.localityId) || card.localityId, priceText: card.priceText || null })), IMMOGR_LOCALITIES);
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
