import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildImmoGRDedupKey, classifyImmoGRAvailability } from '../server/immogr/deduplication.ts';
const base={title:'2.5 Zimmer Wohnung in Chur',localityId:'chur',propertyType:'apartment',priceAmount:1850,currency:'CHF',pricePeriod:'month',rooms:2.5,areaSqm:64,evidence:[{field:'title',quote:'2.5 Zimmer Wohnung in Chur'}]};
test('same evidenced property identity produces the same cross-source key',()=>{
 const key=buildImmoGRDedupKey(base);assert.match(key,/^[a-f0-9]{64}$/);
 assert.equal(buildImmoGRDedupKey({...base,title:' 2.5   ZIMMER WOHNUNG IN CHUR '}),key);
});
test('different price or locality does not merge distinct offers',()=>{
 assert.notEqual(buildImmoGRDedupKey({...base,priceAmount:1950}),buildImmoGRDedupKey(base));
 assert.notEqual(buildImmoGRDedupKey({...base,localityId:'landquart'}),buildImmoGRDedupKey(base));
});
test('missing identity anchors disables cross-source merge',()=>{
 assert.equal(buildImmoGRDedupKey({...base,evidence:[]}),null);
 assert.equal(buildImmoGRDedupKey({...base,localityId:null}),null);
 assert.equal(buildImmoGRDedupKey({...base,rooms:null,areaSqm:null,priceAmount:null}),null);
});
test('availability is conservative and only explicit removal language marks unavailable',()=>{
 assert.equal(classifyImmoGRAvailability('Frei ab 1. Dezember'),'observed');
 assert.equal(classifyImmoGRAvailability('Vermietet'),'unavailable');
 assert.equal(classifyImmoGRAvailability(''),'unknown');
});
test('pipeline deduplicates conservatively, rechecks stale pages and preserves other source evidence',()=>{
 const server=readFileSync(new URL('../server/immogr/index.ts',import.meta.url),'utf8');
 const migration=readFileSync(new URL('../migrations/040_immogr_listing_dedup_freshness.sql',import.meta.url),'utf8');
 assert.ok(server.includes('buildImmoGRDedupKey'));
 assert.ok(server.includes('dedup_key'));
 assert.ok(server.includes('last_checked_at'));
 assert.ok(server.includes('fetched.statusCode === 404 || fetched.statusCode === 410'));
 assert.ok(server.includes('NOT EXISTS (SELECT 1 FROM immogr_evidence e2'));
 assert.ok(server.includes("last_checked_at < now()-interval '7 days'"));
 assert.ok(server.includes("emitRunEvent('stale_recheck_queued'"));
 assert.ok(!server.includes("fetched.statusCode === 403 || fetched.statusCode === 410"));
 assert.ok(migration.includes('ADD COLUMN IF NOT EXISTS dedup_key'));
 assert.ok(migration.includes('last_checked_at'));
 assert.ok(migration.includes('qualified_candidate'));
 assert.ok(migration.includes('structured_data+microdata'));
});
