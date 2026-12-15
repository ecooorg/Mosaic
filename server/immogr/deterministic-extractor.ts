import type { ParsedHtmlPage } from './page-parser.ts';

type Evidence = { field: string; quote: string };
type RawCandidate = Record<string, unknown>;
const asRecord = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const asText = (value: unknown): string => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : typeof value === 'number' ? String(value) : '';
const first = (...values: unknown[]): unknown => values.find((value) => value !== undefined && value !== null && value !== '');
function flatten(value: unknown, output: Record<string, unknown>[], seen = new Set<object>()): void {
  if (Array.isArray(value)) { for (const item of value) flatten(item, output, seen); return; }
  const item = asRecord(value); if (!item || seen.has(item)) return;
  seen.add(item); output.push(item);
  for (const key of ['@graph','mainEntity','item','itemOffered','offers','priceSpecification','address','floorSize','itemListElement','seller','provider','props','pageProps','data','results','items','listings','properties','objects','searchResult','searchResults','cards','payload','location','price']) if (item[key] !== undefined) flatten(item[key], output, seen);
}
function normalizeNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  let raw = asText(value).replace(/[^0-9,.'’\s-]/g, '').replace(/[’'\s]/g, '');
  if (!raw) return null;
  const comma = raw.lastIndexOf(','), dot = raw.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) { const decimal = comma > dot ? ',' : '.'; raw = raw.replace(/[,.]/g, (mark) => mark === decimal ? '.' : ''); }
  else if (comma >= 0) raw = /,\d{1,2}$/.test(raw) ? raw.replace(',', '.') : raw.replace(/,/g, '');
  else if (dot >= 0 && /\.\d{3}$/.test(raw)) raw = raw.replace(/\./g, '');
  const number = Number(raw); return Number.isFinite(number) && number >= 0 ? number : null;
}
function jsonQuote(json: string, key: string): string {
  const match = new RegExp('"' + key + '"\\s*:\\s*(?:"(?:\\\\.|[^"\\\\])*"|[-+]?\\d+(?:\\.\\d+)?|true|false|null)', 'i').exec(json);
  return match?.[0]?.slice(0, 230) || '';
}
function pairQuote(json: string, firstKey: string, secondKey: string): string {
  const a = json.indexOf('"' + firstKey + '"'), b = json.indexOf('"' + secondKey + '"');
  if (a < 0 || b < 0) return '';
  const start = Math.min(a,b), end = Math.max(a,b);
  const quote = json.slice(start, Math.min(json.length, end + 100)).slice(0,230);
  return quote.includes('"' + firstKey + '"') && quote.includes('"' + secondKey + '"') ? quote : '';
}
function snippetAround(value: string, index: number, length: number): string {
  return value.slice(Math.max(0,index-35),Math.min(value.length,index+length+45)).trim().slice(0,230);
}
function normalized(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').toLocaleLowerCase('de-CH').replace(/[^a-z0-9]+/g,' ').trim();
}
function textCandidate(page: ParsedHtmlPage, pageUrl: string, localities: string[]): RawCandidate | null {
  const body = [page.title,page.description,page.text].filter(Boolean).join(' ');
  const locality = localities.find((name) => normalized(body).includes(normalized(name)));
  const localityAt = locality ? body.toLocaleLowerCase('de-CH').indexOf(locality.toLocaleLowerCase('de-CH')) : -1;
  const rent = /(?:CHF|Fr\.?|EUR|€)\s*([0-9][0-9'’.,\s]{0,12})\s*(?:\/\s*|pro\s+|per\s+|par\s+|al\s+|a\s+)?(monat(?:lich)?|month(?:ly)?|mois|mese|mensile|woche|week|semaine|settimana|nacht|night|nuit|notte|saison|season)\b/iu.exec(body);
  const property = /(wohnung|apartment|flat|appartement|appartamento|haus|house|maison|casa|chalet)\b/iu.exec(body) || /(zimmer|room|camera)\b/iu.exec(body);
  const availability = /(frei\s+ab|verfügbar\s+ab|available\s+from|ab\s+sofort|sofort\s+verfügbar|disponible\s+dès|libre\s+dès|disponibile\s+dal|libero\s+da)[^.!?]{0,90}/iu.exec(body);
  const rentalOfferMatch = /(?:\b(?:miet\w*|vermiet\w*|rent(?:al)?|affitto|locazione)\b|\bto\s+let\b|\bfor\s+rent\b|\bzu\s+vermieten\b|à\s+louer|a\s+louer)/iu.exec(body);
  const privateOwner = /(von\s+privat|privatvermieter|private\s+owner|private\s+landlord|privater\s+vermieter|propriétaire\s+privé|proprietario\s+privato|da\s+privato|directement\s+du\s+propriétaire)/iu.exec(body);
  const contact = /(kontaktformular|contact\s+form|nachricht\s+senden|message\s+seller|formulaire\s+de\s+contact|contatta|contacter|scrivi\s+al\s+venditore)/iu.exec(body);
  const title = page.title || (property ? snippetAround(body,property.index,property[0].length) : '');
  if (!locality && !rent && !property) return null;
  const evidence: Evidence[] = [];
  const add = (field: string, quote: string) => { if (quote && quote.length >= 8 && !evidence.some((entry) => entry.field === field)) evidence.push({field,quote:quote.slice(0,230)}); };
  if (title) add('title',title);
  if (rentalOfferMatch) add('rentalOffer',snippetAround(body,rentalOfferMatch.index,rentalOfferMatch[0].length));
  if (locality && localityAt >= 0) add('locality',snippetAround(body,localityAt,locality.length));
  if (property) add('propertyType',snippetAround(body,property.index,property[0].length));
  let amount: number | null = null, currency: string | null = null, period = 'unknown';
  if (rent) {
    amount = normalizeNumber(rent[1]); currency = /EUR|€/i.test(rent[0]) ? 'EUR' : 'CHF';
    period = /monat|month|mois|mese|mensile/i.test(rent[2]) ? 'month' : /woche|week|semaine|settimana/i.test(rent[2]) ? 'week' : /nacht|night|nuit|notte/i.test(rent[2]) ? 'night' : 'season';
    if (amount !== null) { add('priceAmount',rent[0]); add('currency',rent[0]); add('pricePeriod',rent[0]); }
  }
  if (availability) add('availability',availability[0]);
  if (privateOwner) add('ownerClass',privateOwner[0]);
  if (contact) add('directContact',contact[0]);
  const room = /(?:^|[^0-9])([0-9]+(?:[.,][0-9]+)?)\s*(?:zimmer|rooms?|pi[èe]ces?|pieces?|camere|locali|stanze)(?=$|[^a-z])/iu.exec(body);
  if (room) add('rooms',snippetAround(body,room.index,room[0].length));
  const area = /\b([0-9]+(?:[.,][0-9]+)?)\s*(?:m²|m2|qm)\b/iu.exec(body);
  if (area) add('areaSqm',snippetAround(body,area.index,area[0].length));
  const propertyType = property ? (/wohnung|apartment|flat|appartement|appartamento/i.test(property[0]) ? 'apartment' : /haus|house|maison|casa/i.test(property[0]) ? 'house' : /chalet/i.test(property[0]) ? 'chalet' : 'room') : 'unknown';
  return { pageType:'listing_detail',pageTitle:page.title,candidates:[{title,url:pageUrl,locality:locality||null,propertyType,priceAmount:amount,currency,pricePeriod:period,rooms:room?normalizeNumber(room[1]):null,areaSqm:area?normalizeNumber(area[1]):null,availability:availability?.[0]||null,rentalOffer:Boolean(rentalOfferMatch),ownerClass:privateOwner?'private_owner':'unknown',directContact:contact?(/kontaktformular|contact\s+form|formulaire\s+de\s+contact/i.test(contact[0])?'contact_form':'platform_message'):'unknown',minTermYears:null,evidence,extractionMethod:'source_adapter'}],notes:['Deterministic visible-text extraction; unknown fields remain unknown.']};
}

/** Extract conservative listing facts from public JSON-LD and visible page text without an LLM. */
function microdataCandidate(page: ParsedHtmlPage, pageUrl: string): RawCandidate | null {
  const entries=[...(page.metadata||[]),...(page.microdata||[])];
  const get=(...keys:string[])=>entries.find((item)=>keys.includes(item.property.toLowerCase()));
  const nameEntry=get('name')||get('og:title','twitter:title');
  const localityEntry=get('addresslocality');
  const typeEntry=get('@type');
  const priceEntry=get('price','product:price:amount');
  const currencyEntry=get('pricecurrency','product:price:currency');
  const periodEntry=get('unittext','billingduration','rentalperiod');
  const availabilityEntry=get('availabilitystarts','availability','validfrom');
  const roomsEntry=get('numberofrooms','numberofbedrooms');
  const areaEntry=get('floorsize','floorarea','area');
  const name=asText(nameEntry?.value)||page.title;
  const locality=asText(localityEntry?.value);
  const typeValue=asText(typeEntry?.value).toLowerCase();
  const body=[page.title,page.description,page.text].filter(Boolean).join(' ');
  const propertyType=/apartment|flat|wohnung|appartement|appartamento/.test(typeValue+' '+body)?'apartment':/house|maison|casa|haus/.test(typeValue+' '+body)?'house':/chalet/.test(typeValue+' '+body)?'chalet':/room|zimmer|camera/.test(typeValue+' '+body)?'room':'unknown';
  const amount=normalizeNumber(priceEntry?.value);
  const currency=asText(currencyEntry?.value||'').toUpperCase();
  const unit=asText(periodEntry?.value);
  const period=/month|monthly|monat|mois|mese|mensile|p1m/i.test(unit)?'month':/week|weekly|woche|semaine|settimana|p1w/i.test(unit)?'week':/night|nightly|nacht|nuit|notte|p1n/i.test(unit)?'night':/season|saison/i.test(unit)?'season':'unknown';
  const availability=asText(availabilityEntry?.value);
  const rooms=normalizeNumber(roomsEntry?.value),area=normalizeNumber(areaEntry?.value);
  const rentalOfferMatch=/(?:\b(?:miet\w*|vermiet\w*|rent(?:al)?|affitto|locazione)\b|\bto\s+let\b|\bfor\s+rent\b|\bzu\s+vermieten\b|à\s+louer|a\s+louer)/iu.exec(body);
  const ownerMatch=/(von\s+privat|privatvermieter|private\s+owner|private\s+landlord|privater\s+vermieter|propriétaire\s+privé|proprietario\s+privato|da\s+privato|directement\s+du\s+propriétaire)/iu.exec(body);
  const contactMatch=/(kontaktformular|contact\s+form|nachricht\s+senden|message\s+seller|formulaire\s+de\s+contact|contatta|contacter|scrivi\s+al\s+venditore)/iu.exec(body);
  if(!name||(!locality&&amount===null&&propertyType==='unknown'))return null;
  const evidence:Evidence[]=[];
  const add=(field:string,quote:string)=>{if(quote&&quote.length>=8&&!evidence.some((item)=>item.field===field))evidence.push({field,quote:quote.slice(0,230)});};
  add('title',nameEntry?.quote||name);add('locality',localityEntry?.quote||locality);if(typeEntry)add('propertyType',typeEntry.quote);if(rentalOfferMatch)add('rentalOffer',snippetAround(body,rentalOfferMatch.index,rentalOfferMatch[0].length));
  if(amount!==null)add('priceAmount',priceEntry?.quote||'');if(currency==='CHF'||currency==='EUR')add('currency',currencyEntry?.quote||'');
  if(period!=='unknown')add('pricePeriod',periodEntry?.quote||'');if(availability)add('availability',availabilityEntry?.quote||'');
  if(rooms!==null)add('rooms',roomsEntry?.quote||'');if(area!==null)add('areaSqm',areaEntry?.quote||'');
  if(ownerMatch)add('ownerClass',ownerMatch[0]);if(contactMatch)add('directContact',contactMatch[0]);
  return {pageType:'listing_detail',pageTitle:page.title,candidates:[{title:name,url:pageUrl,locality:locality||null,propertyType,priceAmount:amount,currency:currency==='CHF'||currency==='EUR'?currency:null,pricePeriod:period,rooms,areaSqm:area,availability:availability||null,rentalOffer:Boolean(rentalOfferMatch),ownerClass:ownerMatch?'private_owner':'unknown',directContact:contactMatch?(/kontaktformular|contact\s+form|formulaire\s+de\s+contact/i.test(contactMatch[0])?'contact_form':'platform_message'):'unknown',minTermYears:null,evidence,extractionMethod:page.microdata?.length?'microdata':'structured_data'}],notes:['Microdata and Open Graph extraction; unsupported fields remain unknown.']};
}
export type ImmoGRAdapterProfile='portal_structured_first'|'classified_visible_text'|'community_visible_text'|'public_social_only'|'generic_public_page';
export function resolveImmoGRSourceAdapter(sourceId:string,host=''):ImmoGRAdapterProfile{
 const id=sourceId.toLowerCase(),domain=host.toLowerCase().replace(/^www\./,'');
 if(id==='facebook_public'||domain==='facebook.com')return 'public_social_only';
 if(['tutti','anibis'].includes(id)||['tutti.ch','anibis.ch'].includes(domain))return 'classified_visible_text';
 if(id==='ronorp'||domain==='ronorp.ch')return 'community_visible_text';
 if(['flatfox','homegate','immoscout24','realadvisor'].includes(id)||['flatfox.ch','homegate.ch','immoscout24.ch','realadvisor.ch'].includes(domain))return 'portal_structured_first';
 return 'generic_public_page';
}


export type ImmoGRDetailLink = { title: string; url: string; snippet: string };

/** Extract individual same-host detail links from a locality-specific rental catalogue. */
export function extractImmoGRDetailLinks(input: { page: ParsedHtmlPage; pageUrl: string; sourceHost: string; localities: string[]; maxLinks?: number }): ImmoGRDetailLink[] {
 const baseHost=input.sourceHost.toLowerCase().replace(/^www\./,'');
 const rentalContext=/(?:\brent\b|\bmieten\b|\bwohnung\b|\bapartment\b|\bvermietung\b|\blocation\b|\blouer\b|\bferienwohn\w*|\bferienhaus\w*|\bchalet\b|\bunterkunft\w*|\baccommodation\b|\bholiday\b)/i.test([input.page.title,input.page.description,input.pageUrl].join(' '));
 if(!rentalContext)return [];
 const normalizeLocality=(value:string)=>normalized(value);
 const localityAliases=(name:string):string[]=>{
  const key=normalizeLocality(name);
  const aliases:Record<string,string[]>={tschiertschen:['tschiertschen praden','tschiertschen-praden'],praden:['tschiertschen praden','tschiertschen-praden']};
  return [key,...(aliases[key]||[])].filter(Boolean);
 };
 const localityTokens=input.localities.flatMap(localityAliases).filter(Boolean);
 const localityPostcodes:Record<string,string[]>={chur:['7000','7001'],tschiertschen:['7064'],praden:['7064']};
 const postcodes=input.localities.flatMap(name=>localityPostcodes[normalizeLocality(name)]||[]);
 const pageScopeText=normalizeLocality(input.page.title+' '+input.page.description+' '+input.pageUrl);
 const pageIsLocal=localityTokens.some(token=>pageScopeText.includes(token))||postcodes.some(postcode=>pageScopeText.includes(postcode));
 const seen=new Set<string>(),result:ImmoGRDetailLink[]=[];
 const limit=Math.max(1,Math.min(30,Math.floor(input.maxLinks||20)));
 for(const link of input.page.links||[]){
  let url:URL;try{url=new URL(link.url,input.pageUrl);}catch{continue;}
  const host=url.hostname.toLowerCase().replace(/^www\./,'');
  if(url.protocol!=='https:'||(host!==baseHost&&!host.endsWith('.'+baseHost))||url.username||url.password)continue;
  const path=url.pathname.toLowerCase();
  if(/(?:trefferliste|search|results|result-list|suchergebnis|filter|\/ukv\/result\/?$|\/rent\/[^/]+\/?$|\/mieten\/[^/]+\/?$)/i.test(path))continue;
  const realAdvisorDetail=host==='realadvisor.ch'&&/^\/de\/mieten\/wohnung\/(?!$)[a-z0-9][a-z0-9-]{5,}/i.test(path);
   const churTourismusDetail=host==='shop.churtourismus.ch'&&/^\/[^/]+\/ukv\/house\/[^/]+$/i.test(path);
  if(churTourismusDetail){
   const pathLocality=/^\/([^/]+)\/ukv\/house\/[^/]+$/i.exec(path)?.[1]||'';
   const normalizeSlug=(value:string)=>normalized(value).replace(/\s+/g,'-');
   const selectedSlugs=input.localities.flatMap(name=>localityAliases(name).map(normalizeSlug));
   if(!selectedSlugs.includes(normalizeSlug(pathLocality)))continue;
  }
  const genericDetail=/(?:\/listing\/|\/detail\/|\/property\/|\/object\/|\/objekt\/|\/annonce\/|\/annunci\/)[a-z0-9][a-z0-9._~-]{2,}/i.test(path)
   || /\/(?:immobilien|immobilier)\/(?:rent|mieten|location)\/.+\/(?:[a-z0-9-]*\d{5,}|\d{5,})\/?$/i.test(path);
  if(!realAdvisorDetail&&!churTourismusDetail&&!genericDetail)continue;
  const linkText=String(link.text||'');
  const searchable=normalizeLocality(linkText+' '+url.pathname+' '+url.search);
  const linkIsLocal=localityTokens.some(token=>searchable.includes(token))||postcodes.some(postcode=>searchable.includes(postcode));
  const explicitPlace=/(?:\bin\s+|\bnear\s+|\bbei\s+|à\s+|\ba\s+)([a-z][a-z\s'-]{1,35})$/i.exec(normalizeLocality(linkText));
  const selectedNames=localityTokens.map(token=>token.trim());
  if(explicitPlace&&!selectedNames.includes(explicitPlace[1].trim())&&!postcodes.some(postcode=>searchable.includes(postcode)))continue;
  // A locality-specific catalogue may link to detail slugs that omit the town;
  // still fetch them, then require exact locality evidence on the detail page.
  if(localityTokens.length&&!linkIsLocal&&!pageIsLocal)continue;
  url.hash='';for(const key of [...url.searchParams.keys()])if(/^utm_/i.test(key)||['gclid','fbclid','mc_cid','mc_eid'].includes(key.toLowerCase()))url.searchParams.delete(key);
  const canonical=url.toString();if(seen.has(canonical))continue;seen.add(canonical);
  result.push({title:String(link.text||input.page.title||'Property listing').replace(/\s+/g,' ').trim().slice(0,180),url:canonical,snippet:String(link.text||'').slice(0,500)});
  if(result.length>=limit)break;
 }
 return result;
}

/** A catalogue URL is never itself a property listing detail page. */
export function isImmoGRCatalogPageUrl(value: string): boolean {
 try {
  const parsed=new URL(value);
  const path=parsed.pathname.toLowerCase().replace(/\/+$/,'');
  const parsedHost=parsed.hostname.toLowerCase().replace(/^www\./,'');
  if(parsedHost==='shop.churtourismus.ch'&&/^\/[^/]+\/ukv\/house\/[^/]+$/i.test(path))return false;
  if(parsedHost==='shop.churtourismus.ch'&&/^\/[^/]+\/ukv(?:\/result)?$/i.test(path))return true;
  const hasObjectId=/(?:^|[-_/])\d{5,}(?:$|[-_/])/.test(path);
  if(hasObjectId && /\/(?:listing|detail|property|object|objekt|annonce|annunci|immobilienangebot)\//.test(path))return false;
  return /\/(?:rent|rental|mieten|search|results|trefferliste)(?:\/[^/]+)?$/.test(path)
   || /\/mieten\/suchen\/.*\/liste$/.test(path)
   || /\/properties\/(?:rent|rental)\//.test(path)
   || /\/(?:de\/)?mieten\/(?:kanton-[^/]+|\d{4}-[^/]+)(?:\/(?:wohnung|haus|zimmer))?$/.test(path)
   || /\/(?:de\/)?mieten\/[^/]+\/(?:wohnung|haus|zimmer)$/.test(path)
   || /\/mieten\/(?:wohnung\/)?ort-[^/]+$/.test(path)
   || /\/(?:de\/)?wohnung\/mieten\/ort-[^/]+$/.test(path)
   || (/\/immobilien\/(?:rent|mieten)\//.test(path)&&/trefferliste|suchergebnis|ort-/i.test(path));
 } catch { return false; }
}

export function extractImmoGRDeterministicCandidates(input: { page: ParsedHtmlPage; pageUrl: string; localities: string[]; allowedLinks?: string[]; sourceId?: string; sourceHost?: string }): Record<string, unknown> {
  const profile=resolveImmoGRSourceAdapter(input.sourceId||'',input.sourceHost||'');
  const pageContent=[input.page.title,input.page.description,input.page.text].join(' ');
  const catalogPage=isImmoGRCatalogPageUrl(input.pageUrl)||(input.page.jsonLd||[]).some((item)=>/ItemList/i.test(JSON.stringify(item)))||/(?:search results|suchergebnisse|trefferliste|immobilien mieten in)/i.test(input.page.title);
  if(profile==='public_social_only' && /log in|sign in|log into facebook|you must log in|connect to facebook|see more on facebook/i.test(pageContent)) return {pageType:'login_gate',pageTitle:input.page.title,candidates:[],notes:['Public Facebook page is login-gated; automated access is not attempted.']};
  const objects: Record<string, unknown>[] = [];
  for (const item of input.page.jsonLd || []) flatten(item,objects);
  const candidates: RawCandidate[] = [];
  const seen = new Set<string>();
  for (const item of objects) {
    const type = (Array.isArray(item['@type']) ? item['@type'] : [item['@type']]).map(asText).join(' ').toLowerCase();
    const itemList = /itemlist/i.test(type);
    const offer = asRecord(item.offers) || (/\boffer\b/i.test(type) ? item : null);
    const property = asRecord(item.itemOffered) || item;
    const propertyType = (Array.isArray(property['@type']) ? property['@type'] : [property['@type'] ?? item['@type'] ?? property.propertyType ?? item.propertyType]).map(asText).join(' ').toLowerCase();
    if (!/(apartment|house|residence|accommodation|lodgingbusiness|singlefamily|chalet)/i.test(propertyType) && !(property.offers || item.offers || property.price || item.price)) continue;
    const name = asText(property.name ?? property.title ?? property.headline ?? item.name ?? item.title ?? item.headline ?? input.page.title);
    if (!name) continue;
    const address = asRecord(property.address) || asRecord(item.address) || asRecord(property.location) || asRecord(item.location);
    const locality = asText(first(address?.addressLocality,address?.city,address?.name,property.addressLocality,item.addressLocality));
    const priceSpec = asRecord(offer?.priceSpecification) || asRecord(property.priceSpecification) || {};
    const priceObject=asRecord(property.price)||asRecord(item.price)||{};
    const amount = normalizeNumber(first(offer?.price,priceSpec.price,typeof property.price==='object'?null:property.price,typeof item.price==='object'?null:item.price,priceObject.amount,priceObject.value));
    const currency = asText(first(offer?.priceCurrency,priceSpec.priceCurrency,property.priceCurrency,item.priceCurrency,priceObject.currency)).toUpperCase();
    const unit = asText(first(priceSpec.unitText,priceSpec.unitCode,priceSpec.billingDuration,offer?.unitText,property.rentalPeriod));
    const period = /month|monthly|monat|mois|mese|mensile|p1m/i.test(unit) ? 'month' : /week|weekly|woche|semaine|settimana|p1w/i.test(unit) ? 'week' : /night|nightly|nacht|nuit|notte|p1n/i.test(unit) ? 'night' : /season|saison/i.test(unit) ? 'season' : 'unknown';
    const availability = asText(first(offer?.availabilityStarts,offer?.availability,offer?.validFrom,property.availabilityStarts));
    const rooms = normalizeNumber(first(property.numberOfRooms,property.numberOfBedrooms,item.numberOfRooms));
    const floor = asRecord(property.floorSize) || asRecord(property.floorArea);
    const area = normalizeNumber(first(floor?.value,property.floorSize,property.floorArea));
    const ownerText = asText(first(property.description,item.description)) + ' ' + input.page.text;
    const rentalSourceText=[input.page.title,input.page.description,input.page.text].filter(Boolean).join(' ');
    const rentalOfferMatch=/(?:\b(?:miet\w*|vermiet\w*|rent(?:al)?|affitto|locazione)\b|\bto\s+let\b|\bfor\s+rent\b|\bzu\s+vermieten\b|à\s+louer|a\s+louer)/iu.exec(rentalSourceText);
    const ownerMatch = /(von\s+privat|privatvermieter|private\s+owner|private\s+landlord|privater\s+vermieter)/i.exec(ownerText);
    const contactMatch = /(kontaktformular|contact\s+form|nachricht\s+senden|message\s+seller)/i.exec(input.page.text);
    const propertyJson = JSON.stringify(property);
    const offerJson = JSON.stringify(offer || item);
    const titleQuote = jsonQuote(propertyJson,'name') || jsonQuote(propertyJson,'title') || jsonQuote(propertyJson,'headline');
    const localityQuote = jsonQuote(propertyJson,'addressLocality') || jsonQuote(propertyJson,'city') || jsonQuote(JSON.stringify(address||{}),'addressLocality') || jsonQuote(JSON.stringify(address||{}),'city');
    const propertyQuote = jsonQuote(propertyJson,'@type') || jsonQuote(propertyJson,'propertyType');
    const priceQuote = pairQuote(offerJson,'price','priceCurrency') || pairQuote(propertyJson,'price','priceCurrency') || jsonQuote(propertyJson,'price') || jsonQuote(propertyJson,'amount');
    const currencyQuote = jsonQuote(offerJson,'priceCurrency') || jsonQuote(propertyJson,'priceCurrency') || jsonQuote(propertyJson,'currency');
    const periodQuote = jsonQuote(offerJson,'unitText') || jsonQuote(offerJson,'unitCode') || jsonQuote(offerJson,'billingDuration') || jsonQuote(propertyJson,'rentalPeriod');
    const availabilityQuote = jsonQuote(offerJson,'availabilityStarts') || jsonQuote(offerJson,'availability') || jsonQuote(offerJson,'validFrom');
    const evidence: Evidence[] = [];
    const add = (field:string,quote:string) => { if(quote && quote.length>=8 && !evidence.some((entry)=>entry.field===field)) evidence.push({field,quote:quote.slice(0,230)}); };
    add('title',titleQuote); add('locality',localityQuote); if(rentalOfferMatch)add('rentalOffer',snippetAround(rentalSourceText,rentalOfferMatch.index,rentalOfferMatch[0].length));
    if (/apartment|flat/i.test(propertyType) || /house|singlefamily/i.test(propertyType) || /chalet/i.test(propertyType)) add('propertyType',propertyQuote);
    if(amount!==null && (currency==='CHF'||currency==='EUR')) { add('priceAmount',priceQuote); add('currency',currencyQuote); }
    if(period!=='unknown') add('pricePeriod',periodQuote);
    if(availability) add('availability',availabilityQuote);
    if(rooms!==null) add('rooms',jsonQuote(propertyJson,'numberOfRooms') || jsonQuote(propertyJson,'numberOfBedrooms'));
    if(area!==null) add('areaSqm',pairQuote(propertyJson,'value','unitCode') || jsonQuote(propertyJson,'floorArea'));
    if(ownerMatch) add('ownerClass',ownerMatch[0]);
    if(contactMatch) add('directContact',contactMatch[0]);
    const rawUrl = asText(first(property.url,item.url));
    const allowed = new Set(input.allowedLinks || []);
    let normalizedRawUrl='',sameSourceHost=false;
    try{
      const parsedUrl=rawUrl?new URL(rawUrl,input.pageUrl):null;
      if(parsedUrl){
        normalizedRawUrl=parsedUrl.toString();
        const baseHost=(input.sourceHost||new URL(input.pageUrl).hostname).toLowerCase().replace(/^www\\./,'');
        const candidateHost=parsedUrl.hostname.toLowerCase().replace(/^www\\./,'');
        sameSourceHost=parsedUrl.protocol==='https:'&&(candidateHost===baseHost||candidateHost.endsWith('.'+baseHost));
      }
    }catch{}
    const candidateUrl = normalizedRawUrl && (allowed.has(normalizedRawUrl)||sameSourceHost) ? normalizedRawUrl : (!itemList&&!catalogPage ? input.pageUrl : '');
    if (!candidateUrl) continue;
    const key = candidateUrl.replace(/[?#].*$/,'');
    if(seen.has(key)) continue;
    seen.add(key);
    candidates.push({title:name,url:candidateUrl,locality:locality||null,propertyType:/apartment|flat|appartement|appartamento/i.test(propertyType)?'apartment':/house|singlefamily|maison|casa/i.test(propertyType)?'house':/chalet/i.test(propertyType)?'chalet':'unknown',rentalOffer:Boolean(rentalOfferMatch),priceAmount:amount,currency:currency==='CHF'||currency==='EUR'?currency:null,pricePeriod:period,rooms,areaSqm:area,availability:availability||null,ownerClass:ownerMatch?'private_owner':'unknown',directContact:contactMatch?/kontaktformular|formulaire\s+de\s+contact/i.test(contactMatch[0])?'contact_form':'platform_message':'unknown',minTermYears:null,evidence,extractionMethod:'structured_data'});
    if(candidates.length>=15) break;
  }
  const normalizeLocality=(value:string)=>value.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().trim();
  const selectedLocalities=new Set(input.localities.map(normalizeLocality));
  const localityScopedCandidates=candidates.filter(candidate=>Boolean(candidate.locality)&&selectedLocalities.has(normalizeLocality(String(candidate.locality))));
  const microdata=microdataCandidate(input.page,input.pageUrl);
  const microdataCandidates=((microdata?.candidates as RawCandidate[]|undefined)||[]).filter(candidate=>Boolean(candidate.locality)&&selectedLocalities.has(normalizeLocality(String(candidate.locality))));
  const combined=[...localityScopedCandidates,...microdataCandidates];
  if(combined.length){
    const merged=new Map<string,RawCandidate>();
    for(const candidate of combined){
      const key=asText(candidate.url)||asText(candidate.title),existing=merged.get(key);
      if(!existing){merged.set(key,candidate);continue;}
      const mergedCandidate={...existing,...candidate};
      for(const field of ['locality','priceAmount','currency','rooms','areaSqm','availability','minTermYears'] as const)if(existing[field]!==null&&existing[field]!==undefined&&existing[field]!=='')mergedCandidate[field]=existing[field];
      if(existing.propertyType&&existing.propertyType!=='unknown')mergedCandidate.propertyType=existing.propertyType;
      if(existing.ownerClass&&existing.ownerClass!=='unknown')mergedCandidate.ownerClass=existing.ownerClass;
      if(existing.directContact&&existing.directContact!=='unknown')mergedCandidate.directContact=existing.directContact;
      mergedCandidate.evidence=[...((existing.evidence as Evidence[])||[]),...((candidate.evidence as Evidence[])||[])].filter((item,index,array)=>array.findIndex((other)=>other.field===item.field&&other.quote===item.quote)===index);
      mergedCandidate.extractionMethod=existing.extractionMethod==='structured_data'?'structured_data+microdata':candidate.extractionMethod;
      merged.set(key,mergedCandidate);
    }
    return {pageType:'listing_detail',pageTitle:input.page.title,candidates:[...merged.values()].slice(0,15),notes:['Adapter profile: '+profile+'. Structured data, microdata and visible-text facts are combined conservatively.']};
  }
  const textResult=textCandidate(input.page,input.pageUrl,input.localities);
  if(textResult)return {...textResult,notes:['Adapter profile: '+profile+'.',...((textResult.notes as string[])||[])]};
  return {pageType:'unknown',pageTitle:input.page.title,candidates:[],notes:['Adapter profile: '+profile+'. No deterministic listing facts found.']};
}
