import type { ParsedHtmlPage } from './page-parser.ts';
import { isImmoGRCatalogPageUrl } from './deterministic-extractor.ts';
export type ImmoGRPageType='homepage'|'catalog'|'listing_detail'|'login_gate'|'profile'|'other';
const norm=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').toLocaleLowerCase('de-CH').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
function hasLocality(text:string,names:string[]){const h=' '+norm(text)+' ';return names.some(n=>{const v=norm(n);return v.length>2&&h.includes(' '+v+' ');});}
function flatten(v:unknown,out:string[]=[]):string[]{if(Array.isArray(v)){for(const x of v)flatten(x,out);}else if(v&&typeof v==='object'){const r=v as Record<string,unknown>;out.push(JSON.stringify(r));for(const k of ['@graph','mainEntity','item','itemOffered','offers','address','itemListElement'])if(r[k]!==undefined)flatten(r[k],out);}return out;}
export function classifyImmoGRPage(input:{page:ParsedHtmlPage;pageUrl:string;localityNames:string[]}):ImmoGRPageType{
 let u:URL;try{u=new URL(input.pageUrl);}catch{return 'other';}
 const p=u.pathname.toLowerCase().replace(/\/+$/,'')||'/',title=String(input.page.title||'').toLowerCase();
 const body=String(input.page.text||''),blocks=(input.page.contentBlocks||[]).join(' ');
 const ld=flatten(input.page.jsonLd||[]).map(x=>x.toLowerCase()),content=[body,blocks,ld.join(' ')].join(' ').slice(0,40000);
 if(/log in|sign in|login|anmelden|connexion|accedi|you must log in|register to continue/i.test(content.slice(0,5000)))return 'login_gate';
 if(/\/(?:profile|user|users|member|members|account|login)(?:\/|$)/i.test(p))return 'profile';
 if(p==='/')return 'homepage';
 if(/wg-zimmer|wohngemeinschaft|parkplatz|stellplatz|parking|gastfreundschaft|hospitality|hotelzimmer|hotel|lodging|accommodation|pension|guesthouse|gasthof|immobilienpreise|preisstatistik|preis-pro-m2|price-per-square-meter|mietpreise/i.test(p)||/\bwg[- ]zimmer\b|wohngemeinschaft|parkplatz mieten|parking space|\bhotel\b|hotelzimmer|lodging|accommodation|pension|guesthouse|gasthof|immobilienpreise|preisstatistik|preis pro m[²2]/i.test(title))return 'catalog';
 if(/\/(?:de\/)?mieten\/[^/]+\/(?:wohnung|haus|zimmer|parkplatz|wg-zimmer|gastfreundschaft)$/.test(p)||/\/(?:de\/)?mieten\/\d{4}-[^/]+(?:\/(?:wohnung|haus|zimmer|parkplatz|wg-zimmer))?$/.test(p)||/\/(?:de\/)?immobilienpreise-pro-m2(?:\/|$)/.test(p)||isImmoGRCatalogPageUrl(input.pageUrl)||p==='/graubuenden'||/suchergebnisse|trefferliste|search results|immobilien mieten in/i.test(title))return 'catalog';
 if(!hasLocality(content,input.localityNames))return 'other';
 if(ld.some(x=>/itemlist|searchresultspage|collectionpage/.test(x)))return 'catalog';
 const structured=ld.some(x=>/"@type"\s*:\s*"(?:apartment|house|singlefamilyresidence)"/i.test(x)&&/"offers"\s*:/.test(x)&&/"address"\s*:/.test(x)&&/"numberofrooms"|"numberofbedrooms"/.test(x));
 const detail=/\/(?:listing|detail|property|object|objekt|annonce|annunci|immobilienangebot)\/[^/]+$/i.test(p)||/\/(?:de\/)?mieten\/\d{4}-[^/]+\/(?:wohnung|haus)\/[^/]+$/i.test(p)||/\/(?:rent|rental|location)\/[^/]+\/[^/]+\/[^/]+$/i.test(p);
 return structured||detail?'listing_detail':'other';
}
