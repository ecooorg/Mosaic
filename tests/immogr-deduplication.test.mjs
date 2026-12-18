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
