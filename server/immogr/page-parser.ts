export type ParsedHtmlPage = {
  title: string; description: string; canonicalUrl: string | null; text: string; contentBlocks: string[];
  links: Array<{ text: string; url: string }>; jsonLd: unknown[];
  metadata?: Array<{ property: string; value: string; quote: string }>;
  microdata?: Array<{ property: string; value: string; quote: string }>;
};
function decodeEntities(value: string): string {
 return value.replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
 .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(0x10ffff,Number(n)))).replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(Math.min(0x10ffff,parseInt(n,16))));
}
function stripMarkup(value:string):string{
 return decodeEntities(value.replace(/<!--([\s\S]*?)-->/g,' ').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi,' ').replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi,' ').replace(/<[^>]+>/g,' ').replace(/[\u0000-\u001f\s]+/g,' ').trim());
}
function attr(tag:string,name:string):string{
 const escaped=name.replace(/[.*+?^{}()|[\]\\]/g,'\\$&');
 const match=tag.match(new RegExp('\\b'+escaped+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s>]+))','i'));
 return decodeEntities(match?.[1]??match?.[2]??match?.[3]??'');
}
export function parseImmoGRHtml(html:string,pageUrl:string):ParsedHtmlPage{
 const titleMatch=html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
 const metaTags=[...html.matchAll(/<meta\b[^>]*>/gi)].map(match=>match[0]);
 const metadata:Array<{property:string;value:string;quote:string}>=[];
 for(const tag of metaTags){const property=(attr(tag,'property')||attr(tag,'name')||attr(tag,'itemprop')).toLowerCase(),value=attr(tag,'content');if(property&&value)metadata.push({property,value:value.slice(0,1000),quote:tag.slice(0,230)});}
 const metaValue=(...keys:string[])=>metadata.find(item=>keys.includes(item.property))?.value||'';
 const descriptionTag=metaTags.find(tag=>/\bname\s*=\s*["']description["']/i.test(tag));
 const description=(descriptionTag?attr(descriptionTag,'content'):'')||metaValue('og:description','twitter:description');
 const canonicalTag=[...html.matchAll(/<link\b[^>]*>/gi)].map(match=>match[0]).find(tag=>/\brel\s*=\s*["']canonical["']/i.test(tag));
 let canonicalUrl:string|null=null;try{canonicalUrl=canonicalTag?new URL(attr(canonicalTag,'href'),pageUrl).toString():metaValue('og:url')?new URL(metaValue('og:url'),pageUrl).toString():null;}catch{}
 const links:Array<{text:string;url:string}>=[];
 for(const match of html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)){const href=attr(match[0],'href');if(!href)continue;try{const url=new URL(href,pageUrl);if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)links.push({text:stripMarkup(match[1]).slice(0,180),url:url.toString()});}catch{}if(links.length>=200)break;}
 const microdata:Array<{property:string;value:string;quote:string}>=[];
 for(const match of html.matchAll(/<([a-z][\w:-]*)\b[^>]*>/gi)){
  const tag=match[0],tagName=match[1].toLowerCase(),index=match.index||0,itemprop=attr(tag,'itemprop'),itemtype=attr(tag,'itemtype');
  if(itemtype)microdata.push({property:'@type',value:itemtype,quote:tag.slice(0,230)});
  if(!itemprop)continue;
  let value=attr(tag,'content')||attr(tag,'datetime')||attr(tag,'value')||attr(tag,'href')||attr(tag,'src'),quote=tag;
  if(!value){const contentStart=index+tag.length,closeAt=html.toLowerCase().indexOf('</'+tagName,contentStart);if(closeAt>contentStart&&closeAt-contentStart<=1000){value=stripMarkup(html.slice(contentStart,closeAt));const closeEnd=html.indexOf('>',closeAt);if(closeEnd>0)quote=html.slice(index,Math.min(closeEnd+1,index+230));}}
  if(value)for(const property of itemprop.split(/\s+/).filter(Boolean))microdata.push({property,value:value.slice(0,500),quote:quote.slice(0,230)});
  if(microdata.length>=120)break;
 }
 const jsonLd:unknown[]=[];
 for(const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{jsonLd.push(JSON.parse(match[1].trim()));}catch{}if(jsonLd.length>=30)break;}
 for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  const tag='<script'+match[1]+'>',isJson=/\btype\s*=\s*["']application\/json["']/i.test(tag),isAppState=/\bid\s*=\s*["']__NEXT_DATA__["']/i.test(tag);
  if(!isJson&&!isAppState)continue;
  const raw=match[2].trim();if(!raw||raw.length>250000||jsonLd.length>=30)continue;
  try{jsonLd.push(JSON.parse(decodeEntities(raw)));}catch{}
 }
 const bodyMatch=html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i),bodyHtml=bodyMatch?.[1]||html;
 const contentHtml=bodyHtml.replace(/<(nav|header|footer|aside)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
 const text=stripMarkup(contentHtml).slice(0,30000);
 const title=stripMarkup(titleMatch?.[1]||'').slice(0,300)||metaValue('og:title','twitter:title').slice(0,300);
 // Prefer semantic cards/articles. Generic list items are a fallback only when no semantic blocks exist.
 const blockCandidates:string[]=[];
 const addBlocks=(pattern:RegExp)=>{for(const match of contentHtml.matchAll(pattern)){const value=stripMarkup(match[1]);if(value.length>=40)blockCandidates.push(value.slice(0,5000));if(blockCandidates.length>=1500)break;}};
 for(const match of contentHtml.matchAll(/<([a-z][\w:-]*)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi)){
  if(blockCandidates.length>=1500)break;
  const marker=(attr('<x '+match[2]+'>','class')+' '+attr('<x '+match[2]+'>','id')).toLowerCase();
  if(!/(card|listing|property|offer|result|post|feed|accommodation|entry|item|object)/.test(marker))continue;
  const value=stripMarkup(match[3]);if(value.length>=40)blockCandidates.push(value.slice(0,5000));
 }
 if(!blockCandidates.length)addBlocks(/<article\b[^>]*>([\s\S]*?)<\/article>/gi);
 if(!blockCandidates.length)addBlocks(/<li\b[^>]*>([\s\S]*?)<\/li>/gi);
 const contentBlocks:string[]=[];
 for(const value of blockCandidates.sort((a,b)=>a.length-b.length)){
  if(contentBlocks.some(existing=>existing===value||existing.includes(value)||value.includes(existing)))continue;
  contentBlocks.push(value);
 }
 return {title,description:description.slice(0,1000),canonicalUrl,text,contentBlocks:contentBlocks.slice(0,1000),links,jsonLd,metadata,microdata};
}

/** Return individual structured listing objects mentioning selected localities without merging unrelated feed cards. */
export function extractImmoGRStructuredLocalityBlocks(values: unknown[], localities: string[], maxBlocks = 100): string[] {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
  const needles = localities.map(normalize).filter((value) => value.length > 2);
  const output: string[] = [];
  const seen = new Set<object>();
  const visit = (value: unknown, depth = 0): void => {
    if (depth > 16 || output.length >= maxBlocks || value == null) return;
    if (Array.isArray(value)) { for (const item of value) visit(item, depth + 1); return; }
    if (typeof value !== 'object') return;
    const item = value as Record<string, unknown>;
    if (seen.has(item)) return;
    seen.add(item);
    const serialized = JSON.stringify(item);
    const normalizedJson = normalize(serialized);
    const localMatch = needles.some((needle) => normalizedJson.includes(needle));
    const types = (Array.isArray(item['@type']) ? item['@type'] : [item['@type']]).map((entry) => String(entry || '')).join(' ');
    const listingType = /apartment|house|residence|accommodation|lodgingbusiness|singlefamily|chalet|realestatelisting/i.test(types);
    const title = String(item.name || item.title || item.headline || '');
    const hasPrice = Object.keys(item).some((key) => /price|rent|amount|offers|cost/i.test(key));
    if (localMatch && (listingType || (title.length > 2 && hasPrice))) {
      output.push(serialized.slice(0, 12000));
      return;
    }
    for (const child of Object.values(item)) if (child && typeof child === 'object') visit(child, depth + 1);
  };
  for (const value of values) visit(value);
  return output;
}

/** Prefer the original publication timestamp over a later modification timestamp. */
export function extractImmoGRPublicationDate(page: ParsedHtmlPage): string | null {
  const preferredKeys = new Set(['dateposted','datepublished','article:published_time','published_time','publishdate','uploaddate','datecreated']);
  const values: unknown[] = [];
  for (const item of page.metadata || []) if (preferredKeys.has(item.property.toLowerCase())) values.push(item.value);
  for (const item of page.microdata || []) if (preferredKeys.has(item.property.toLowerCase())) values.push(item.value);
  const visit = (value: unknown, depth = 0): void => {
    if (depth > 12 || value == null) return;
    if (Array.isArray(value)) { for (const child of value.slice(0, 200)) visit(child, depth + 1); return; }
    if (typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (preferredKeys.has(key.toLowerCase())) values.push(child);
      if (child && typeof child === 'object') visit(child, depth + 1);
    }
  };
  for (const item of page.jsonLd || []) visit(item);
  for (const value of values) {
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const raw = String(value).trim();
    if (!raw || raw.length > 80) continue;
    const timestamp = Date.parse(raw);
    if (Number.isFinite(timestamp) && timestamp > 0) return new Date(timestamp).toISOString();
  }
  return null;
}
