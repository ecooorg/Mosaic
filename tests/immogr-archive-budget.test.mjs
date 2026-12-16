import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { auditArchive } from '../scripts/immogr-archive-budget.mjs';

test('archive cap, locality profiles and source record counts',async()=>{
 const r=auditArchive();
 const index=JSON.parse(await readFile(new URL('../data/immogr/archive/locality-index.json',import.meta.url),'utf8'));
 const activeTargets=index.targets.filter(target=>target.archiveState==='collecting');
 assert.equal(r.targetLocalities,45);
 assert.ok(activeTargets.length>=4);
 assert.ok(r.archiveBytes<=r.capBytes);
 assert.ok(r.populatedLocalities>=activeTargets.length&&r.populatedLocalities<=r.targetLocalities);
 assert.ok(r.recordFiles.some(x=>activeTargets.some(target=>target.id===x.localityId)&&x.file==='properties.jsonl'&&x.records>0));
 assert.ok(r.recordFiles.some(x=>activeTargets.some(target=>target.id===x.localityId)&&x.file==='documents.jsonl'&&x.records>0));
 const manualTotal=Object.values(r.manualUploadCounts).reduce((sum,count)=>sum+count,0);
 assert.ok(manualTotal>0);
 assert.ok(Object.keys(r.manualUploadCounts).every(id=>index.targets.some(target=>target.id===id)));
});
