import { createHash } from 'node:crypto';
export type ImmoGRDedupInput={title?:string|null;localityId?:string|null;propertyType?:string|null;priceAmount?:number|null;currency?:string|null;pricePeriod?:string|null;rooms?:number|null;areaSqm?:number|null;evidence?:Array<{field:string;quote:string}>};
function normalizeTitle(value:string):string{return value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');}
export function buildImmoGRDedupKey(input:ImmoGRDedupInput):string|null{
 const title=normalizeTitle(String(input.title||'')),localityId=String(input.localityId||'').trim(),propertyType=String(input.propertyType||'unknown').trim();
 const titleEvidence=(input.evidence||[]).some(item=>item.field==='title'&&item.quote&&item.quote.length>=8);
 const anchors=[input.priceAmount!=null,input.rooms!=null,input.areaSqm!=null].filter(Boolean).length;
 if(!titleEvidence||title.length<8||!localityId||propertyType==='unknown'||anchors<1)return null;
 const price=input.priceAmount!=null&&input.currency&&input.pricePeriod?[Number(input.priceAmount).toFixed(2),String(input.currency).toUpperCase(),String(input.pricePeriod)].join(':'):'';
 return createHash('sha256').update([localityId,propertyType,title,price,input.rooms??'',input.areaSqm??''].join('|')).digest('hex');
}
export function classifyImmoGRAvailability(value:unknown):'unknown'|'observed'|'unavailable'{
 const text=String(value||'').normalize('NFKC').toLowerCase();
 if(!text.trim())return 'unknown';
 if(/not available|no longer available|unavailable|outofstock|soldout|rented|let already|vermietet|bereits vergeben|nicht verfügbar|non disponible|non disponibile|affittato|loué|vendu|ausverkauft/.test(text))return 'unavailable';
 return 'observed';
}
