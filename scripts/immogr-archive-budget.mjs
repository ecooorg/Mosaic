#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function auditArchive(repoRoot=root){
 const archive=path.join(repoRoot,'data/immogr/archive');
 const budget=JSON.parse(fs.readFileSync(path.join(archive,'storage-budget.json'),'utf8'));
 const index=JSON.parse(fs.readFileSync(path.join(archive,'locality-index.json'),'utf8'));
 const targets=index.targets||[];
 if(targets.length!==45||new Set(targets.map(x=>x.id)).size!==45)throw new Error('locality-index must contain 45 unique locality IDs');
 const files=[];
 function walk(dir){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const full=path.join(dir,ent.name);if(ent.isSymbolicLink())throw new Error('archive symlink forbidden: '+full);if(ent.isDirectory())walk(full);else if(ent.isFile())files.push(full);}}
 walk(archive);
 const bytes=files.reduce((n,f)=>n+fs.statSync(f).size,0);
 if(bytes>budget.maximumTotalBytes)throw new Error('Archive over budget: '+bytes+' > '+budget.maximumTotalBytes);
 const summary=[];
 const manualUploadCounts={};
 const manualDir=path.join(archive,'manual_uploads');
 const manualFiles=fs.existsSync(manualDir)?fs.readdirSync(manualDir).filter(name=>name.toLowerCase().endsWith('.pdf')):[];
 const normalizeTokenText=value=>' '+String(value||'').toLowerCase().replaceAll('ä','a').replaceAll('ö','o').replaceAll('ü','u').replaceAll('é','e').replaceAll('è','e').replaceAll('ê','e').replaceAll('ô','o').replaceAll('à','a').replaceAll('ç','c').replace(/[^a-z0-9]+/g,' ').trim()+' ';
 for(const loc of targets){
  const aliases=[loc.id,loc.canonicalName,...(loc.aliases||[])].filter(Boolean).map(normalizeTokenText);
  manualUploadCounts[loc.id]=manualFiles.filter(name=>{const normalized=normalizeTokenText(name);return aliases.some(alias=>normalized.includes(alias));}).length;
 }
 for(const loc of targets){
  const dir=path.join(archive,loc.id);if(!fs.existsSync(dir))continue;
  const manifestFile=path.join(dir,'manifest.json');if(!fs.existsSync(manifestFile))throw new Error('Missing manifest for '+loc.id);
  const manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'));
  const sourceFile=path.join(dir,'source-registry.json');
  const sources=fs.existsSync(sourceFile)?JSON.parse(fs.readFileSync(sourceFile,'utf8')).sources||[]:[];
  const counts={};
  for(const name of ['documents.jsonl','properties.jsonl','rentals.jsonl','evidence.jsonl']){
   const full=path.join(dir,name);if(!fs.existsSync(full))continue;
   const size=fs.statSync(full).size;if(size>32*1024*1024)throw new Error('JSONL shard >32MB: '+loc.id+'/'+name);
   const lines=fs.readFileSync(full,'utf8').split(/\r?\n/).filter(Boolean);const parsed=[];
   for(let i=0;i<lines.length;i++){if(Buffer.byteLength(lines[i])>2*1024*1024)throw new Error('JSONL record >2MB: '+loc.id+'/'+name+':'+(i+1));try{parsed.push(JSON.parse(lines[i]));}catch(e){throw new Error('Bad JSONL '+loc.id+'/'+name+':'+(i+1)+' '+e.message);}}
   for(const row of parsed)if(row.localityId&&row.localityId!==loc.id)throw new Error('Wrong localityId in '+loc.id+'/'+name);
   counts[name]=parsed.length;summary.push({localityId:loc.id,file:name,records:parsed.length,bytes:size});
  }
  if(manifest.totals){const ownerFamily=(manifest.sourceFamilies||[]).find(family=>family.id==='owner_supplied_public_exports');const ownerSourceCount=Number(ownerFamily?.sourceCount||0);if(manifest.totals.sources!==sources.length+ownerSourceCount)throw new Error('Source count mismatch: '+loc.id);if(Number(manifest.processing?.manualDocuments||0)!==ownerSourceCount)throw new Error('Manual source count mismatch: '+loc.id);if(ownerSourceCount>manualUploadCounts[loc.id])throw new Error('Manual upload file count mismatch: '+loc.id);if(manifest.totals.documents!==(counts['documents.jsonl']||0))throw new Error('Document count mismatch: '+loc.id);if(manifest.totals.propertyRecords!==(counts['properties.jsonl']||0))throw new Error('Property count mismatch: '+loc.id);}
 }
 const git=spawnSync('git',['count-objects','-vH'],{cwd:repoRoot,encoding:'utf8'});
 const pack=(git.status===0?(git.stdout||'').split(/\r?\n/).find(x=>x.startsWith('size-pack:')):null)||'size-pack: unavailable';
 return {archiveBytes:bytes,capBytes:budget.maximumTotalBytes,files:files.length,targetLocalities:targets.length,populatedLocalities:targets.filter(x=>fs.existsSync(path.join(archive,x.id,'manifest.json'))).length,recordFiles:summary,manualUploadCounts,gitObjectPack:pack};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const result=auditArchive();console.log(JSON.stringify(result,null,2));console.log('Archive budget/schema audit PASS');}catch(e){console.error('Archive budget/schema audit FAIL:',e.message);process.exit(1);}}
