import { fetchImmoGRPage } from './page-fetcher.ts';
import { extractLinks, extractText, getDocumentProxy } from 'unpdf';

export type RegisteredSource = { label: string; url: string; sourceId: string; format: 'html' | 'pdf' };
export type RegisteredTarget = { benchmarkId: string; benchmarkTitle: string; locality?: string; localityAliases?: string[]; excludedLocalities?: string[]; sourceUrls: RegisteredSource[] };
export type SourceCard = { id: string; title: string; url: string; host: string; locality: string | null; priceText: string | null; priceAmount: number | null; currency: string | null; pricePeriod: string | null; rooms: number | null; excerpt: string; sourceId: string; httpStatus: number; fetchedAt: string; sourceUrls: string[]; qualification: 'evidence_qualified'; evidenceType: 'live_detail' | 'historical_catalogue_entry' };
export type SourceQueueItem = { url: string; label: string; sourceId: string; format: 'html' | 'pdf'; localityName?: string; localityAliases?: string[]; excludedLocalities?: string[] };
export type SourceObservation = { requestedUrl: string; finalUrl?: string; sourceId: string; label: string; status: 'retrieved' | 'failed' | 'unsupported'; reason?: string; httpStatus?: number; pageTitle?: string; textLength?: number; discoveredDetailUrls?: number; cardCreated?: boolean; pageText?: string; observedAt?: string; documentPageCount?: number; extractedEntryCount?: number; coverageStatus?: 'html_text' | 'pdf_text' | 'pdf_partial' | 'unreadable' };

function decode(value: string): string {
  return value.replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function visibleText(html: string): string {
  return decode(html.replace(/<(script|style|noscript|svg|template)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|tr|section|article)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[\t\u00a0 ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function pageTitle(html: string): string {
  const candidates = [html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1], html.match(/<meta\b[^>]*(?:property|name)=["']og:title["'][^>]*content=["']([^"']+)["'][^>]*>/i)?.[1], html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]];
  for (const candidate of candidates) { const clean = decode(String(candidate || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); if (clean.length > 2) return clean.slice(0, 180); }
  return '';
}
function canonicalSourceUrl(value: string): string {
  const url = new URL(value);
  url.hash = '';
  if (/\/ukv\//i.test(url.pathname)) url.searchParams.delete('lang');
  return url.toString();
}
function normalizedLocality(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').toLocaleLowerCase('de-CH').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}
function localityNamesForTarget(target: RegisteredTarget): string[] {
  const values = [target.locality, ...(target.localityAliases || [])];
  return [...new Set(values.map(value => String(value || '').trim()).filter(value => value.length > 2))];
}
function localityMatch(text: string, localityNames: readonly string[]): string | null {
  const normalized = ' ' + normalizedLocality(text) + ' ';
  for (const name of localityNames) {
    const needle = normalizedLocality(name);
    if (needle.length > 2 && normalized.includes(' ' + needle + ' ')) return name;
  }
  return null;
}
function linksFrom(html: string, baseUrl: string, localityNames: readonly string[], excludedLocalities: readonly string[], parentText: string): string[] {
  const found = new Set<string>();
  const sourceHost = new URL(baseUrl).hostname.toLowerCase();
  const parentHasLocality = localityMatch(parentText + ' ' + baseUrl, localityNames) !== null;
  const explicitOtherLocality = (text: string) => localityMatch(text, excludedLocalities) !== null && localityMatch(text, localityNames) === null;
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      let url = new URL(decode(match[1]), baseUrl);
      if (/duckduckgo\.com$/i.test(url.hostname) && url.searchParams.has('uddg')) url = new URL(url.searchParams.get('uddg')!);
      const anchorText = decode(match[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
      const combined = anchorText + ' ' + url.pathname + ' ' + url.search;
      const accommodationHint = /ferienwohnung|ferienhaus|unterkunft|chalet|maien[sä]ss|apartment|wohnung|holiday home|holiday apartment|vacation rental|rental|mieten|listing|property|rooms?\b/i.test(combined);
      const localityHint = localityMatch(combined, localityNames) !== null;
      const otherLocality = explicitOtherLocality(combined);
      const brochurePdf = url.pathname.toLowerCase().endsWith('.pdf') && /download|pdf|brosch|unterkunft|ferien/i.test(combined) && (localityHint || parentHasLocality) && !otherLocality;
      const sameHost = url.hostname.toLowerCase() === sourceHost;
      const sameHostDetail = sameHost && /\/ukv\/house\//i.test(url.pathname) && (localityHint || parentHasLocality) && !otherLocality;
      const sameHostLocalListing = sameHost && /(?:ferienwohnung|ferienhaus|unterkunft|chalet|apartment|wohnung|listing|property|rooms?)/i.test(url.pathname) && !/\/ukv\/(?:contact|result|search|map|order)/i.test(url.pathname) && (localityHint || parentHasLocality) && !otherLocality;
      const isSearchOrSocial = /(?:duckduckgo|google|bing|facebook|instagram|youtube|linkedin|booking|airbnb|vrbo|holidu|tripadvisor|fewo-direkt|expedia)\./i.test(url.hostname);
      const externalDetail = !sameHost && !isSearchOrSocial && accommodationHint && (localityHint || parentHasLocality) && url.pathname.length > 1 && !isAggregatorIndex(url.toString()) && !otherLocality;
      if (url.protocol === 'https:' && (sameHostDetail || sameHostLocalListing || externalDetail || (brochurePdf && (sameHost || localityHint)))) found.add(canonicalSourceUrl(url.toString()));
    } catch { /* malformed or non-public result link */ }
  }
  return [...found];
}
function isCatalogue(url: string): boolean { const parsed = new URL(url); return /\/ukv\/?$/i.test(parsed.pathname) || /\/ukv\/(?:result|search)\//i.test(parsed.pathname) || /\/ukv\/search$/i.test(parsed.pathname); }
function isDetailPath(url: string): boolean { return /\/ukv\/house\//i.test(new URL(url).pathname); }

/** Follow only explicit next-page links or numbered pages on the same catalogue route. */
function paginationLinksFrom(html: string, baseUrl: string): string[] {
  const source = new URL(baseUrl);
  if (!isCatalogue(baseUrl)) return [];
  const found = new Set<string>();
  const candidates: Array<{ attrs: string; text: string }> = [
    ...[...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(match => ({ attrs: match[1] || '', text: decode((match[2] || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() })),
    ...[...html.matchAll(/<link\b([^>]*)>/gi)].map(match => ({ attrs: match[1] || '', text: '' })),
  ];
  const attribute = (attrs: string, name: string): string => {
    const doubleQuoted = attrs.match(new RegExp(name + '\\s*=\\s*"([^"]*)"', 'i'));
    const singleQuoted = attrs.match(new RegExp(name + "\\s*=\\s*'([^']*)'", 'i'));
    return decode(doubleQuoted?.[1] ?? singleQuoted?.[1] ?? '');
  };
  for (const candidate of candidates) {
    const href = attribute(candidate.attrs, 'href');
    if (!href) continue;
    try {
      const url = new URL(href, baseUrl);
      if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== source.hostname.toLowerCase() || url.pathname !== source.pathname) continue;
      const numberedPage = [...url.searchParams.entries()].some(([key, value]) =>
        /^(?:page|pageno|pagenumber|seite)$/i.test(key) && /^\d+$/.test(value) && Number(value) > 1,
      );
      const relNext = /(?:^|\s)next(?:\s|$)/i.test(attribute(candidate.attrs, 'rel'));
      const labelledNext = /^(?:next|weiter|nächste(?: seite)?|suivant|successivo|siguiente)(?:\b|$)/i.test(
        attribute(candidate.attrs, 'aria-label') + ' ' + candidate.text,
      );
      if (numberedPage || relNext || labelledNext) found.add(canonicalSourceUrl(url.toString()));
    } catch { /* malformed or non-public pagination link */ }
  }
  return [...found];
}

/** Same-host /ukv/ links are queued only when they are property details or verified catalogue pagination. */
function isQueueableChild(child: string, paginationUrls: ReadonlySet<string>): boolean { const pathname = new URL(child).pathname; return !/\/ukv\//i.test(pathname) || isDetailPath(child) || paginationUrls.has(canonicalSourceUrl(child)); }
/** Aggregator index pages list many unrelated properties; they are evidence of a platform, not one accommodation. */
function isAggregatorIndex(url: string): boolean {
  const parsed = new URL(url); const host = parsed.hostname.toLowerCase();
  if (!/(?:^|\.)(?:airbnb|vrbo|booking|holidu|tripadvisor|fewo-direkt|expedia)\.[a-z.]+$/.test(host)) return false;
  return !/\/(?:rooms|h|hotel|details?)\/[^/]+/i.test(parsed.pathname);
}
function localityIn(text: string, localityNames: readonly string[]): string | null {
  return localityMatch(text, localityNames);
}
function propertySectionText(html: string, text: string, title: string): string {
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '';
  const anchor = decode(heading.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() || title;
  const index = anchor ? text.toLocaleLowerCase('de-CH').indexOf(anchor.toLocaleLowerCase('de-CH')) : -1;
  return (index >= 0 ? text.slice(index, index + 1400) : text.slice(0, 1400)).trim();
}
function hasResidentialUnitEvidence(title: string, excerpt: string, isPdf: boolean): boolean {
  const text = title + ' ' + excerpt;
  return /ferienwohnung|ferienhaus|ferienunterkunft|unterkunft|chalet|maien[sä]ss|apartment|appartement|wohnung|holiday (?:home|apartment)|vacation rental/i.test(text)
    || (isPdf && /(?:^|\s)W(?:\s|$)|wohnung|haus|chalet/i.test(text));
}
function hasRentalEvidence(text: string, isPdf: boolean): boolean {
  return /vermiet|miet|rent(?:al|ed|ing)?|ferien|holiday|vacation|unterkunft|accommodation|gästezimmer|guest.?room|pro nacht|per night|saison|season|beherberg/i.test(text)
    || (isPdf && /(?:^|\s)W(?:\s|$)/.test(text));
}
function propertyLocalityEvidence(title: string, excerpt: string, localityNames: readonly string[], excluded: readonly string[]): string | null {
  const evidence = title + ' ' + excerpt;
  const matched = localityMatch(evidence, localityNames);
  if (!matched) return null;
  const normalized = ' ' + normalizedLocality(evidence) + ' ';
  for (const name of excluded) {
    const locality = normalizedLocality(name);
    if (!locality) continue;
    const addressForms = [
      ' in ' + locality + ' ',
      ' in inner ' + locality + ' ',
      ' at ' + locality + ' ',
      ' adresse ' + locality + ' ',
      ' address ' + locality + ' ',
      ' standort ' + locality + ' ',
      ' wohnort ' + locality + ' ',
    ];
    if (addressForms.some(form => normalized.includes(form))) return null;
  }
  return matched;
}
function isSearchEngineHost(host: string): boolean {
  return /(^|\.)(duckduckgo|google|bing|search\.brave)\.[a-z.]+$|(^|\.)html\.duckduckgo\.com$/i.test(host);
}
function isChallengeHtml(html: string): boolean {
  return /(captcha|recaptcha|hcaptcha|turnstile|verify you are human|robot check|access denied|cloudflare challenge|unusual traffic|automated queries)/i.test(visibleText(html).slice(0, 12000));
}

function priceFacts(text: string): { priceText: string | null; priceAmount: number | null; currency: string | null; pricePeriod: string | null } {
  const match = text.match(/(?:CHF|Fr)[^0-9]{0,3}(\d[\d'’.,]*)(?:\s*(?:\/|pro\s+)(Nacht|Woche|Monat|Tag|night|week|month))?/i) || text.match(/(\d[\d'’.,]*)\s*CHF(?:\s*(?:\/|pro\s+)(Nacht|Woche|Monat|Tag))?/i);
  if (!match) return { priceText: null, priceAmount: null, currency: null, pricePeriod: null };
  const rawAmount = match[1].replace(/[’']/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.');
  const amount = Number(rawAmount); const periodRaw = match[2] || '';
  const period = /nacht|night|tag/i.test(periodRaw) ? 'night' : /woche|week/i.test(periodRaw) ? 'week' : /monat|month/i.test(periodRaw) ? 'month' : periodRaw ? 'day' : null;
  return { priceText: match[0].slice(0, 90), priceAmount: Number.isFinite(amount) ? amount : null, currency: /CHF|Fr/i.test(match[0]) ? 'CHF' : null, pricePeriod: period };
}
function normalizedPropertyKey(title: string): string {
  return decode(title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\b(?:ferienwohnung|ferienhaus|ferienunterkunft|unterkunft|chalet|maien[sä]ss|apartment|appartement|holiday home|holiday apartment)\b/gi, ' ')
    .replace(/\b(?:tschiertschen|praden)\b/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function roomCount(text: string): number | null { const match = text.match(/(\d+(?:[.,]\d+)?)\s*(?:Zimmer|Zimmerwohnung|rooms?|pi[eè]ces|vani)\b/i); if (!match) return null; const value = Number(match[1].replace(',', '.')); return Number.isFinite(value) ? value : null; }



export function extractPdfAccommodationEntries(text: string, localityNames: readonly string[], excludedLocalities: readonly string[] = []): Array<{title:string;excerpt:string}> {
  const lines = text.split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const entries: Array<{title:string;excerpt:string}> = [];
  let inTargetSection = false;
  let activeLocality = '';
  for (let i = 0; i < lines.length; i++) {
    const sectionLocality = localityMatch(lines[i], localityNames);
    const targetHeader = sectionLocality !== null && lines[i].split(/\s+/).length <= 4;
    const excludedHeader = localityMatch(lines[i], excludedLocalities) !== null && lines[i].split(/\s+/).length <= 4;
    if (targetHeader) { inTargetSection = true; activeLocality = sectionLocality || ''; continue; }
    if (excludedHeader) { inTargetSection = false; activeLocality = ''; continue; }
    const postalMatch = /\b\d{4,5}\s+/.test(lines[i]) && sectionLocality !== null;
    const gridMarker = /^[A-Z]\d{1,3}$/.test(lines[i]);
    if (!inTargetSection && !postalMatch) continue;
    if (!postalMatch && !gridMarker) continue;
    const candidates = postalMatch ? [lines[i - 1], lines[i - 2], lines[i - 3]] : [lines[i + 1], lines[i + 2]];
    let raw = candidates.find(line => Boolean(line) && !/^[A-Z]\d{1,3}$/.test(line!) && /[A-Za-zÄÖÜäöüß]{3,}/.test(line!) && !/^(?:W|H|EZ|DZ|ferienwohnungen|apartment)$/i.test(line!));
    if (!raw) continue;
    raw = raw.replace(/^[A-Z]\d{1,3}\s+/, '').trim();
    const tokens = raw.split(/\s+/);
    let title = tokens[0];
    if (/^(?:Ob)$/i.test(tokens[0] || '') && /^(?:der)$/i.test(tokens[1] || '')) title = tokens.slice(0, 3).join(' ');
    else if (/^(?:Uf)$/i.test(tokens[0] || '') && /^(?:Ägerta|Aegerta)$/i.test(tokens[1] || '')) title = tokens.slice(0, 2).join(' ');
    else if (/^(?:Ferienwohnung|Ferienhaus|Chalet|Maiensäss|Maiensaess|Haus|Apartment)$/i.test(tokens[0] || '')) title = tokens.slice(0, 2).join(' ');
    else if (/^(?:Aux)$/i.test(tokens[0] || '')) title = tokens.slice(0, 2).join(' ');
    title = title.replace(/[.,;:]+$/, '').trim();
    if (title.length < 3) continue;
    const excerpt = [activeLocality, ...lines.slice(Math.max(0, postalMatch ? i - 2 : i), Math.min(lines.length, i + 7))].filter(Boolean).join(' ').slice(0, 360);
    if (propertyLocalityEvidence(title, excerpt, localityNames, excludedLocalities) && !entries.some(item => normalizedPropertyKey(item.title) === normalizedPropertyKey(title))) entries.push({title,excerpt});
  }
  return entries;
}
/** Locality-scoped source retrieval; search pages are discovery-only and property cards require evidence qualification. */
export async function crawlRegisteredSources(targets: readonly RegisteredTarget[], options: { concurrency?: number; timeoutMs?: number; maxPages?: number; maxQueuedUrls?: number; signal?: AbortSignal; fetchPage?: typeof fetchImmoGRPage } = {}): Promise<{ cards: SourceCard[]; observations: SourceObservation[]; summary: Record<string, number> }> {
  const fetchPage = options.fetchPage || fetchImmoGRPage;
  const unique = new Map<string, { label: string; sourceId: string; format: 'html' | 'pdf' }>();
  for (const target of targets) for (const source of target.sourceUrls) { const key = canonicalSourceUrl(source.url); if (!unique.has(key)) unique.set(key, { label: source.label, sourceId: source.sourceId, format: source.format }); }
  const localityBySource = new Map<string, { localityName: string; localityAliases: string[]; excludedLocalities: string[] }>();
  for (const target of targets) {
    const names = localityNamesForTarget(target);
    const localityName = target.locality || names[0] || target.benchmarkTitle;
    const localityAliases = [...new Set([...(target.localityAliases || []), ...names.filter(name => normalizedLocality(name) !== normalizedLocality(localityName))])];
    const excludedLocalities = [...new Set(target.excludedLocalities || [])];
    for (const source of target.sourceUrls) localityBySource.set(canonicalSourceUrl(source.url), { localityName, localityAliases, excludedLocalities });
  }
  const maxQueuedUrls = Math.max(50, Math.min(1000, Math.floor(options.maxQueuedUrls || 300)));
  const queue: SourceQueueItem[] = [...unique.entries()].slice(0, maxQueuedUrls).map(([url, source]) => ({ url, ...source, ...(localityBySource.get(url) || {}) }));
  const queued = new Set(queue.map(item => item.url));
  
  let queueLimitDrops = Math.max(0, unique.size - queue.length);
  const observations: SourceObservation[] = []; const cards: SourceCard[] = [];
  const hostNextStartAt = new Map<string, number>(); let cursor = 0; let fetched = 0; let failed = 0; let unsupported = 0; let catalogues = 0; let detailLinks = 0; let qualificationRejected = 0;
  const concurrency = Math.max(1, Math.min(8, Math.floor(options.concurrency || 6))); const timeoutMs = Math.max(4000, Math.min(20000, options.timeoutMs || 14000)); const maxPages = Math.max(1, Math.min(160, Math.floor(options.maxPages || 120)));
  const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
  const worker = async () => {
    while (cursor < queue.length && cursor < maxPages && !options.signal?.aborted) {
      const task = queue[cursor++];
      // PDF documents are retrieved and text-extracted below; scanned/image-only PDFs remain evidence-only.
      let url: URL; try { url = new URL(task.url); if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error('unsafe_url'); } catch { failed++; observations.push({ requestedUrl: task.url, sourceId: task.sourceId, label: task.label, status: 'failed', reason: 'invalid_or_unsafe_url' }); continue; }
      const host = url.hostname.toLowerCase(); const scheduledAt = Math.max(Date.now(), hostNextStartAt.get(host) || 0); hostNextStartAt.set(host, scheduledAt + 650); const wait = scheduledAt - Date.now(); if (wait > 0) await pause(wait);
      const result = await fetchPage(url.toString(), { allowedHosts: [host], timeoutMs, maxBytes: 1_500_000, maxRedirects: 4, respectRobots: true, useJinaFallback: false, signal: options.signal });
      if (result.ok === false) { failed++; observations.push({ requestedUrl: task.url, sourceId: task.sourceId, label: task.label, status: 'failed', reason: result.code, httpStatus: result.statusCode }); continue; }
      if (result.page.statusCode !== 200) { failed++; observations.push({ requestedUrl: task.url, finalUrl: result.page.finalUrl, sourceId: task.sourceId, label: task.label, status: 'failed', reason: result.page.statusCode === 202 ? 'async_or_challenge_response' : 'non_canonical_success_status', httpStatus: result.page.statusCode }); continue; }
      const finalUrl = result.page.finalUrl;
      const isPdfUrl = /\.pdf(?:$|[?#])/i.test(url.pathname);
      const isPdf = task.format === 'pdf' || isPdfUrl || /application\/pdf/i.test(result.page.contentType);
      if (isPdf && !/application\/pdf/i.test(result.page.contentType)) {
        unsupported++;
        observations.push({ requestedUrl: task.url, finalUrl, sourceId: task.sourceId, label: task.label, status: 'unsupported', reason: 'pdf_text_extraction_not_enabled', httpStatus: result.page.statusCode });
        continue;
      }
      fetched++;
      const html = result.page.html; let text = visibleText(html); let title = pageTitle(html);
      if (!isPdf && isChallengeHtml(html)) { failed++; observations.push({ requestedUrl: task.url, finalUrl, sourceId: task.sourceId, label: task.label, status: 'failed', reason: 'challenge_or_access_gate', httpStatus: result.page.statusCode }); continue; } let pdfTextExtracted = false; let pdfLinks: string[] = []; let documentPageCount = 0; let extractedEntryCount = 0;
      if (isPdf) { try { if (!result.page.rawBytes) throw new Error('pdf_bytes_missing'); const pdf = await getDocumentProxy(result.page.rawBytes, { maxImageSize: 16000000 }); documentPageCount = pdf.numPages; if (pdf.numPages > 80) throw new Error('pdf_page_limit'); const extracted = await extractText(pdf, { mergePages: true }); text = String(extracted.text || '').slice(0, 90000); pdfTextExtracted = text.trim().length > 80; const linkResult = await extractLinks(pdf); pdfLinks = linkResult.links.flat().filter(value => /^https:\/\//i.test(value)); if (!title) title = text.split(/\r?\n/).map(line => line.trim()).find(line => line.length > 5 && line.length < 180) || ''; } catch (error) { unsupported++; observations.push({ requestedUrl: task.url, finalUrl, sourceId: task.sourceId, label: task.label, status: 'unsupported', reason: 'pdf_extraction_failed:' + String((error as Error)?.message || error).slice(0,100), httpStatus: result.page.statusCode }); continue; } }
      const paginationUrls = new Set(paginationLinksFrom(html, finalUrl));
      const localityNames = [...new Set([task.localityName || '', ...(task.localityAliases || [])].filter(Boolean))];
      const excludedLocalities = task.excludedLocalities || [];
      const childLinks = [...new Set([...linksFrom(html, finalUrl, localityNames, excludedLocalities, text), ...pdfLinks.filter(link => localityMatch(link, localityNames) !== null || localityMatch(text, localityNames) !== null), ...paginationUrls])];
      const pdfEntries = pdfTextExtracted ? extractPdfAccommodationEntries(text, localityNames, excludedLocalities).filter(entry => hasResidentialUnitEvidence(entry.title, entry.excerpt, true) && hasRentalEvidence(entry.title + ' ' + entry.excerpt, true)) : []; extractedEntryCount = pdfEntries.length;
      const catalog = (isPdf && pdfEntries.length > 0) || !isDetailPath(finalUrl) && (isCatalogue(finalUrl) || pdfEntries.length >= 3 || (childLinks.length >= 3 && /unterk[uü]nfte|ferienwohnungen/i.test(title + ' ' + text.slice(0, 800)) && localityMatch(title + ' ' + text + ' ' + finalUrl, localityNames) !== null));
      let cardCreated = pdfEntries.length > 0;
      const discoveryPage = catalog || isSearchEngineHost(new URL(finalUrl).hostname);
      if (discoveryPage) {
        if (catalog) catalogues++;
        for (const entry of pdfEntries) { const propertyKey = normalizedPropertyKey(entry.title); const id = 'pdf-' + propertyKey.replace(/[^a-z0-9]+/g, '-').slice(0,70); if (!cards.some(card => normalizedPropertyKey(card.title) === propertyKey && card.locality === propertyLocalityEvidence(entry.title, entry.excerpt, localityNames, excludedLocalities))) cards.push({ id, title: entry.title, url: canonicalSourceUrl(finalUrl), host: new URL(finalUrl).hostname, locality: localityIn(entry.excerpt, localityNames), priceText: null, priceAmount: null, currency: null, pricePeriod: null, rooms: roomCount(entry.excerpt), excerpt: entry.excerpt, sourceId: task.sourceId, httpStatus: result.page.statusCode, fetchedAt: result.page.fetchedAt, sourceUrls: [canonicalSourceUrl(finalUrl)], qualification: 'evidence_qualified', evidenceType: 'historical_catalogue_entry' }); }
        const frontItems: SourceQueueItem[] = []; const paginationItems: SourceQueueItem[] = []; const backItems: SourceQueueItem[] = [];
        const externalQueuedPerHost = new Map<string, number>(); let externalCandidateCount = 0;
        for (const child of childLinks) {
          if (queued.has(child) || !isQueueableChild(child, paginationUrls)) continue;
          const childHost = new URL(child).hostname.toLowerCase();
          if (childHost !== host) {
            const hostCount = externalQueuedPerHost.get(childHost) || 0;
            if (externalCandidateCount >= 150 || hostCount >= 30) { queueLimitDrops++; continue; }
            externalQueuedPerHost.set(childHost, hostCount + 1); externalCandidateCount++;
          }
          const item: SourceQueueItem = { url: child, label: (paginationUrls.has(child) ? 'Catalogue pagination discovered from ' : 'Local property candidate discovered from ') + task.label, sourceId: task.sourceId, format: 'html', localityName: task.localityName, localityAliases: task.localityAliases, excludedLocalities: task.excludedLocalities };
          (isDetailPath(child) ? frontItems : paginationUrls.has(child) ? paginationItems : backItems).push(item);
        }
        // Preserve detail-first ordering; verified pagination follows property details and precedes generic discovered links.
        const acceptedFront = [...frontItems, ...paginationItems].slice(0, Math.max(0, maxQueuedUrls - queue.length));
        queueLimitDrops += frontItems.length + paginationItems.length - acceptedFront.length;
        for (const item of acceptedFront) queued.add(item.url);
        queue.splice(cursor, 0, ...acceptedFront); detailLinks += acceptedFront.length;
        const acceptedBack = backItems.slice(0, Math.max(0, maxQueuedUrls - queue.length));
        queueLimitDrops += backItems.length - acceptedBack.length;
        for (const item of acceptedBack) queued.add(item.url);
        queue.push(...acceptedBack); detailLinks += acceptedBack.length;
      }
      const facts = priceFacts(text); const rooms = roomCount(text); const propertyText = propertySectionText(html, text, title); const locality = isPdf ? (pdfEntries.length ? propertyLocalityEvidence(pdfEntries[0].title, pdfEntries[0].excerpt, localityNames, excludedLocalities) : null) : propertyLocalityEvidence(title, propertyText, localityNames, excludedLocalities);
      const outsideTargetLocality = locality === null; const aggregatorIndex = isAggregatorIndex(finalUrl);
      const accommodation = /ferienwohnung|ferienhaus|ferienunterkunft|unterkunft|chalet|maien[sä]ss|holiday (?:home|apartment|rental)|vacation rental|appartement|wohnung|haus mieten/i.test(title + ' ' + text.slice(0, 5000));
      const utilityPage = /(?:preise|pricing|price|kontakt|contact|booking|buchen|belegung|availability|galerie|gallery|downloads?|impressum|agb|terms|datenschutz|privacy)(?:\.html)?(?:\/|$)/i.test(new URL(finalUrl).pathname) || /(?:preise|mietpreise|kontakt|buchen|belegungskalender|galerie|downloads|impressum|datenschutz)/i.test(title);
      const detailPage = !isSearchEngineHost(new URL(finalUrl).hostname) && (/\/ukv\/house\//i.test(new URL(finalUrl).pathname) || (!catalog && !utilityPage && accommodation && title.length > 2 && (locality !== null || /(?:\/listing\/|\/property\/|\/ferienwohnung|\/ferienhaus|\/unterkunft)/i.test(new URL(finalUrl).pathname))));
      if (detailPage && !isSearchEngineHost(new URL(finalUrl).hostname) && title && !outsideTargetLocality && !catalog && !aggregatorIndex && hasResidentialUnitEvidence(title, propertyText, false) && hasRentalEvidence(title + ' ' + propertyText, false)) {
        const id = canonicalSourceUrl(finalUrl).replace(/\/$/, '');
        const propertyKey = normalizedPropertyKey(title);
        const duplicate = cards.some(card => card.id === id || (propertyKey.length >= 5 && normalizedPropertyKey(card.title) === propertyKey && card.locality === locality));
        if (!duplicate) { cards.push({ id, title, url: canonicalSourceUrl(finalUrl), host, locality, ...facts, rooms, excerpt: text.slice(0, 520), sourceId: task.sourceId, httpStatus: result.page.statusCode, fetchedAt: result.page.fetchedAt, sourceUrls: [canonicalSourceUrl(finalUrl)], qualification: 'evidence_qualified', evidenceType: 'live_detail' }); cardCreated = true; } else { const existing = cards.find(card => card.id === id || (propertyKey.length >= 5 && normalizedPropertyKey(card.title) === propertyKey && card.locality === locality)); if (existing) { if (!existing.sourceUrls.includes(canonicalSourceUrl(finalUrl))) existing.sourceUrls.push(canonicalSourceUrl(finalUrl)); if (existing.url.toLowerCase().includes('.pdf') && !finalUrl.toLowerCase().includes('.pdf')) { existing.url = canonicalSourceUrl(finalUrl); existing.host = new URL(finalUrl).hostname; existing.title = title.length > existing.title.length ? title : existing.title; existing.sourceId = task.sourceId; existing.httpStatus = result.page.statusCode; } if (!existing.priceText && facts.priceText) Object.assign(existing, facts); if (existing.rooms == null && rooms != null) existing.rooms = rooms; if (text.length > existing.excerpt.length) existing.excerpt = text.slice(0, 520); } }
      } else if (detailPage && title && !catalog && !aggregatorIndex) { qualificationRejected++; }
      observations.push({ requestedUrl: task.url, finalUrl, sourceId: task.sourceId, label: task.label, status: 'retrieved', httpStatus: result.page.statusCode, observedAt: result.page.fetchedAt, pageTitle: title || (pdfTextExtracted ? '(PDF text extracted)' : '(no title in fetched HTML)'), textLength: text.length, pageText: text, discoveredDetailUrls: childLinks.length, cardCreated, ...(isPdf ? { documentPageCount, extractedEntryCount, coverageStatus: pdfTextExtracted ? 'pdf_text' as const : 'pdf_partial' as const } : { coverageStatus: 'html_text' as const }), reason: aggregatorIndex ? 'aggregator_index_page_no_card' : pdfTextExtracted ? 'pdf_text_extracted' : undefined });
    }
  };
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { cards, observations, summary: { registeredTargets: targets.length, uniqueSourceUrls: queue.length, attemptedUrls: observations.length, fetchedPages: fetched, failedPages: failed, unsupportedDocuments: unsupported, cataloguesExpanded: catalogues, cataloguePages: catalogues, discoveredDetailUrls: detailLinks, sourceCards: cards.length, qualificationRejected, pdfDocumentsRetrieved: observations.filter(item => item.documentPageCount != null).length, pdfPagesRead: observations.reduce((sum, item) => sum + (item.documentPageCount || 0), 0), pdfEntryCandidates: observations.reduce((sum, item) => sum + (item.extractedEntryCount || 0), 0), pagesWithText: observations.filter(item => item.coverageStatus === 'html_text' || item.coverageStatus === 'pdf_text').length, pagesWithPartialText: observations.filter(item => item.coverageStatus === 'pdf_partial').length, pagesWithCards: observations.filter(item => item.cardCreated).length, maxPages, maxQueuedUrls, queueLimitDrops, coverageComplete: cursor >= queue.length && queue.length <= maxPages && queueLimitDrops === 0 ? 1 : 0 } };
}
