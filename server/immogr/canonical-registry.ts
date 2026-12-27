import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { contactKey, isListPage, tidyRegistry, type Correction } from './registry-tidy.ts';
import path from 'node:path';
import { IMMOGR_LOCALITIES } from './localities.ts';
import { createHash } from 'node:crypto';
import { cardAddedAt, renderPropertyCardsHtml, type PropertyCardInput } from '../../src/immogr/property-display-model.ts';

type Contact = Record<string, any> & { type?: string; value?: string; role?: string };
type Evidence = Record<string, any> & { url?: string; sourceId?: string };
export type CanonicalProperty = Record<string, any> & {
  propertyId: string; localityId: string; displayName: string; unitType: string;
  address?: string | null; rooms?: number | null; areaSqm?: number | null;
  evidence: Evidence[]; contacts?: Contact[]; roles?: any[]; aliases?: string[];
};

const fold = (value: unknown) => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ß/g, 'ss').toLocaleLowerCase('de-CH').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
const canonicalUrl = (value: unknown) => {
  try { const u = new URL(String(value)); u.hash = ''; for (const k of [...u.searchParams.keys()]) if (/^(utm_|ref$|source$|campaign)/i.test(k)) u.searchParams.delete(k); return u.toString().replace(/\/$/, ''); }
  catch { return ''; }
};
export function normalizeReviewStrings<T>(value: T): T {
  if (typeof value === 'string') return value.replaceAll('требует подтверждение', 'требует подтверждения') as T;
  if (Array.isArray(value)) return value.map(item => normalizeReviewStrings(item)) as T;
  if (value && typeof value === 'object') {
    const normalized: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) normalized[key] = normalizeReviewStrings(item);
    return normalized as T;
  }
  return value;
}

const nonResidentialWords = /\b(hotelzimmer|hotel room|hotel|hotelgebäude|hostel|zimmer im hotel|parking|parkplatz|garage|liftzugang|lift access|aufzug|einstellplatz|lagerraum|office|büro|restaurant|shop|laden|gewerbe|commercial|reception|rezeption|bett\s*\d|landwirtschaftliche betriebsgebäude|andere gebäude für die kollektive unterkunft|gebäude ohne wohnnutzung)\b/i;
function normalizedUnitType(p: Partial<CanonicalProperty>): 'apartment'|'house'|'chalet'|'unknown' {
 const current=String(p.unitType||'').toLowerCase();
 if(current==='apartment'||current==='house'||current==='chalet')return current;
 const text=[p.displayName,p.address,p.description,...(p.aliases||[]),...(p.evidence||[]).map(e=>[e.title,e.entry,e.quote].join(' '))].join(' ');
 if(/\bchalet\b/i.test(text))return 'chalet';
 if(/\b(wohnung|apartment|appartement|flat|maisonette|studio|ferienwohnung)\b/i.test(text))return 'apartment';
 if(/\b(wohnhaus|einfamilienhaus|mehrfamilienhaus|haus|walserhaus|maiensaess|maiensäss|ferienhaus|gaestehaus|gästehaus|guesthouse)\b/i.test(text))return 'house';
 return 'unknown';
}
export function hasNonResidentialBuildingContext(p: Partial<CanonicalProperty>): boolean {
  const context = (p as any).buildingContext || {};
  const text = [context.category, context.class, (p as any).buildingCategoryText, (p as any).buildingClassText].join(' ');
  const locality = String(p.localityId || '');
  const address = fold(p.address);
  const title = fold(p.displayName);
  const aliases = fold((p.aliases || []).join(' '));
  const evidence = fold((p.evidence || []).map(item => [item.title, item.entry, item.quote].join(' ')).join(' '));
  const knownHotelRoom = locality === 'malix' && address.includes('hauptstrasse 4') &&
    (title.includes('moeblierte wohnung') || aliases.includes('moebliertes zimmer 4') || evidence.includes('moebliertes zimmer 4'));
  const knownCollectiveAccommodation = locality === 'laax' &&
    (address.includes('via prada 15') || title.includes('curnera i 6'));
  const knownHotelComplex = locality === 'laax' &&
    (address.includes('via uletsch 1') || title.includes('peaks place'));
  const knownAgriculturalBuilding = locality === 'cazis' &&
    (address.includes('bahnhofstrasse 3') || title.includes('bahnhofstrasse 3')) &&
    /landwirtschaftliche betriebsgebaeude|gebaeude ohne wohnnutzung/i.test(text + ' ' + evidence);
  return nonResidentialWords.test(text) || knownHotelRoom || knownCollectiveAccommodation || knownHotelComplex || knownAgriculturalBuilding;
}
export function isResidentialUnit(p: Partial<CanonicalProperty>): boolean {
  const context = (p as any).buildingContext || {};
  // Parking, garage and lift references are ordinary apartment amenities. Only
  // reject explicit non-residential signals in the property identity or official
  // building classification; never scan free-form descriptions for these words.
  const identityAndClassification = [p.displayName, ...(p.aliases || []), context.category, context.class,
    (p as any).buildingCategoryText, (p as any).buildingClassText, (p as any).buildingTypeLabel].join(' ');
  if (nonResidentialWords.test(identityAndClassification) || hasNonResidentialBuildingContext(p)) return false;
  return normalizedUnitType(p) !== 'unknown';
}
function addressKey(p: CanonicalProperty): string {
  // Recovery/import pipelines sometimes prepend a dwelling label to the postal address.
  // Strip only known listing descriptors; retain the street, house number and postal locality.
  const raw = String(p.address || '').replace(/^\s*(?:(?:penthouse|dachwohnung|wohnung|apartment|appartement|maisonette|studio|ferienwohnung|ferienhaus|chalet)\s+)+(?:mieten\s+)?/i, '');
  const a = fold(raw);
  return a.length >= 8 ? p.localityId + '|' + a : '';
}
function dwellingIdentityKey(p: CanonicalProperty): string {
  const identity = p.officialGwr?.identity || {};
  const dwelling = p.officialGwr?.dwelling || {};
  const ewid = String(dwelling.EWID || identity.EWID || '').trim();
  const egid = String(identity.EGID || '').trim();
  return ewid ? p.localityId + '|gwr-dwelling|' + (egid || 'unknown-building') + '|' + ewid : '';
}
function listingIdentityUrl(value: unknown): string {
  const url = canonicalUrl(value);
  if (!url) return '';
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.toLowerCase();
    // Shared brochures, PDFs and archive documents are provenance, never dwelling identity.
    if (!path || path === '/' ||
      /\/(?:doc|document|documents|download|uploads?|files?|archive)(?:\/|$)/i.test(path) ||
      /\.(?:pdf|docx?|xlsx?|zip|odt|ods)(?:$|\?)/i.test(path) ||
      /\/(impressum|kontakt|contact|about|ueber-uns|über-uns|team|unternehmen|company|agency)(\/|$)/i.test(path) ||
      /\/(wohnung|wohnungen|apartment|apartments|immobilien|angebote|search|results|listings?)(\/)?$/i.test(path) ||
      /\/(ukv|unterkunft|unterkuenfte|accommodation|accommodations|directory|verzeichnis|tourismus)(\/)?$/i.test(path)) return '';
    return url;
  } catch { return ''; }
}
/** Detect a source-catalogue aggregate incorrectly materialized as one dwelling. */
export function isAggregateCatalogueRecord(property: Partial<CanonicalProperty>): boolean {
  const aliases = Array.isArray(property.aliases) ? property.aliases.length : 0;
  const knownAggregates = new Set(['rental-a9fabe200755280545']);
  return aliases >= 12 || knownAggregates.has(String(property.propertyId || ''));
}
export function isBuildingLevelCandidate(property: Partial<CanonicalProperty>): boolean {
  const flags = Array.isArray(property.reviewFlags) ? property.reviewFlags : [];
  const title = [property.displayName, (property as any).buildingTypeLabel, (property as any).buildingCategoryText, (property as any).buildingClassText].join(' ');
  const price = String(property.priceText || '').trim();
  const missingPrice = !price || /^(?:not recorded|unknown|n\/a)$/i.test(price);
  const lacksUnitDetails = property.rooms == null && property.areaSqm == null && missingPrice;
  const institutionalOwner = /(Pensionskasse Graubünden|Soreina AG|Gebäudeversicherung Graubünden)/i.test(JSON.stringify(property.roles || []));
  return flags.includes('multi_unit_building_level_candidate') ||
    flags.includes('institutional_multi_family_residential_building_not_single_house') ||
    (/Mehrfamilienhaus/i.test(title) && (lacksUnitDetails || institutionalOwner));
}
export function hasNoCriticalPropertyFields(property: Partial<CanonicalProperty>): boolean {
  const address = String(property.address || '').trim();
  const price = String(property.priceText || '').trim();
  const missingPrice = !price || /^(?:not recorded|unknown|n\/a)$/i.test(price);
  return !address && property.rooms == null && missingPrice && property.areaSqm == null;
}

function normalizeCanonicalProperty(input: CanonicalProperty): CanonicalProperty {
  const p: CanonicalProperty = normalizeReviewStrings({ ...input }) as CanonicalProperty;
  const flags = new Set<string>(Array.isArray(p.reviewFlags) ? p.reviewFlags : []);
  const flag = (value: string) => flags.add(value);
  const id = String(p.propertyId || '');
  const areaCorrections = new Set([
    'backup-0f5641729857666ddd','backup-37d26e1aef778c8873','backup-dfe1a0ded06c63a446',
    'backup-416514d0dd9c01cdd7','rental-61ed9d6abe1823001f','backup-354599435bc7157166',
    'backup-b4bc1950e34472ccd7','backup-49a062dc4f35686782','rental-32d9be308680234615',
    'backup-3787c41fa250995299','backup-99a0699ea9c3961821','backup-9bc98b3e95598330e4',
    'backup-3aeb7ae4ce9c031768','backup-f98f9c4e5a85ce638b',
    'backup-922241355c206f00cf','backup-926dc298a2312546d0','backup-24e3da6c7cfdd500d5',
    'backup-08c03a29053d992583','backup-b6281dc10b4b6c1b6a'
  ]);
  const rawAddress = String(p.address || '').trim();
  if (/^CHF\s*\d/i.test(rawAddress)) {
    p.address = null;
    flag('address_field_contained_price_not_property_address');
  } else if (/^contact address\b/i.test(rawAddress)) {
    p.contactPostalAddress = rawAddress.replace(/^contact address\s*/i, '').trim() || null;
    p.address = null;
    flag('contact_postal_address_not_dwelling_address');
  } else if (rawAddress) {
    let address = rawAddress
      .replace(/^\s*(?:Dachgeschosswohnung|Maisonette|Wohnung)\s+mieten\s+/i, '')
      .replace(/^\s*mieten\s+/i, '')
      .replace(/^\s*Ferienwohnung\s+/i, '')
      .replace(/^\s*Saelens Ferienwohnung\s+/i, '')
      .replace(/,\s*(?:Ferienwohnungen in|Wohnung mieten in)\s+[^,]+$/i, '')
      .replace(/,\s*Wohnung mieten in\s+[^,]+$/i, '')
      .trim();
    if (address !== rawAddress) flag('address_seo_prefix_or_suffix_removed');
    p.address = address || null;
  }
  if (p.localityId === 'tschiertschen') {
    const title = String(p.displayName || '');
    const evidenceText = (p.evidence || []).map(e => [e.title,e.entry,e.quote].join(' ')).join(' ');
    if (/Ferienwohnung Caluori/i.test(title) && /\bChur\b/i.test(evidenceText)) {
      p.localityId = 'chur'; flag('source_locality_corrected_from_property_listing');
    } else if (/Steinbachhaus|Liliane.s Walserhaus/i.test(title) && /\bPraden\b/i.test(evidenceText)) {
      p.localityId = 'praden'; flag('source_locality_corrected_from_property_listing');
    }
  }
  if (p.localityId === 'churwalden' && /Grasch 14/i.test(String(p.displayName || ''))) {
    p.address = 'Grasch 14, Churwalden'; flag('address_recovered_from_property_name_and_locality');
  }
  if (p.localityId === 'flims' && /Prada 2/i.test(String(p.displayName || ''))) {
    const match = (p.evidence || []).map(e => String(e.quote || '')).join(' ').match(/Via Las Pleuncas 19b, 7017 Flims Dorf/i);
    if (match) { p.address = 'Via Las Pleuncas 19b, 7017 Flims Dorf'; flag('address_recovered_from_property_specific_listing_evidence'); }
  }
  if (p.localityId === 'sils-im-domleschg' && /Aktien 11/i.test(String(p.displayName || ''))) {
    p.address = null; flag('address_is_accommodation_name_not_postal_address');
  }
  if (/Jeninserstrasse 41/i.test(String(p.address || '')) && p.unitType === 'house') {
    p.unitType = 'apartment'; flag('unit_type_corrected_from_apartment_listing_evidence');
  }
  if (/Mehrfamilienhaus/i.test(String(p.displayName || '')) &&
      /(Pensionskasse Graubünden|Soreina AG|Gebäudeversicherung Graubünden)/i.test(JSON.stringify(p.roles || []))) {
    p.buildingTypeLabel = 'Mehrfamilienhaus';
    flag('institutional_multi_family_residential_building_not_single_house');
    flag('multi_unit_building_level_candidate');
  }
  if (/Via Nova 95/i.test(String(p.displayName || ''))) p.displayName = p.displayName.replace(/\bmieten\s+/i, '');
  if (p.localityId === 'grusch' && /Grillplatz 10/i.test(String(p.displayName || ''))) p.address = 'Grillplatz 10, Grüsch';
  if (p.localityId === 'grusch' && /7215 Fanas/i.test([p.displayName,p.address].join(' '))) flag('outside_target_locality_fanas_excluded_from_gruesch_cards');
  if (/^(?:Excerpt)$/i.test(String(p.displayName || '').trim())) {
    p.displayName = 'Объект без названия — требует проверки';
    flag('source_excerpt_mistakenly_used_as_property_title');
  } else {
    p.displayName = String(p.displayName || '').replace(/\s+KOMFORT[- ]WOHNUNG.*$/iu, '').replace(/\s+/gu, ' ').trim();
  }
  if (/Sie verwenden einen veralteten Browser/i.test(String(p.description || ''))) {
    p.description = null; flag('browser_warning_removed_from_description');
  }
  if (typeof p.priceText === 'string') {
    let normalizedPrice = p.priceText
      .replace(/period unknown\s*;\s*unverified\s*;?\s*requires confirmation/ig, 'период оплаты не указан; цена требует подтверждения')
      .replace(/period unknown\s*;\s*требует подтверждение/ig, 'период оплаты не указан; цена требует подтверждения')
      .replace(/unverified\s*;\s*requires confirmation/ig, 'цена требует подтверждения')
      .replace(/unverified\s*;\s*требует подтверждение/ig, 'цена требует подтверждения')
      .replace(/period unknown/ig, 'период оплаты не указан')
      .replace(/requires confirmation/ig, 'требует подтверждения')
      .replace(/\bunverified\b/ig, 'не подтверждена')
      .replace(/\s*\/\s*month\b/ig, ' / месяц')
      .replace(/\s*\/\s*year\b/ig, ' / год')
      .replace(/\s*\/\s*week\b/ig, ' / неделю');
    if (normalizedPrice !== p.priceText) {
      p.priceTextRaw = p.priceText;
      p.priceText = normalizedPrice;
      flag('price_note_language_normalized');
    }
  }
  if (typeof p.askingRentPeriod === 'string') {
    const period = p.askingRentPeriod.toLowerCase();
    const russianPeriod = ({ month: 'месяц', monthly: 'месяц', year: 'год', yearly: 'год', week: 'неделю', weekly: 'неделю', day: 'день', daily: 'день' } as Record<string,string>)[period];
    if (russianPeriod) { p.askingRentPeriodRaw = p.askingRentPeriod; p.askingRentPeriod = russianPeriod; flag('price_note_language_normalized'); }
  }
  p.contacts = (p.contacts || []).filter(contact => !/^026-12-01\)$/i.test(String(contact.value || '').trim()));
  if ((input.contacts || []).length !== p.contacts.length) flag('invalid_ocr_phone_fragment_removed');
  const uniqueContacts = new Map<string, Contact>();
  for (const contact of p.contacts) {
    const key = [fold(contact.type), fold(contact.value)].join('|');
    const prior = uniqueContacts.get(key);
    const sources = [...(contact.sources || []), ...(contact.source ? [contact.source] : [])];
    if (!prior) { uniqueContacts.set(key, { ...contact, sources }); continue; }
    prior.sources = mergeUnique<any>(prior.sources || (prior.source ? [prior.source] : []), sources, source => [canonicalUrl(source?.url), fold(source?.title)].join('|'));
    if (prior.role !== contact.role) prior.role = 'public_contact_role_unverified';
    if (prior.directness !== contact.directness) prior.directness = 'public_contact_role_unverified';
  }
  p.contacts = [...uniqueContacts.values()];
  p.roles = (p.roles || []).filter(role => !/Geben Sie einfach den Ort ein/i.test(String(role.name || '')));
  if ((input.roles || []).length !== p.roles.length) flag('search_form_placeholder_removed_from_contact_roles');
  const evidenceMap = new Map<string, Evidence>();
  for (const item of p.evidence || []) {
    const url = canonicalUrl(item.url);
    const key = url ? [url, fold(item.title)].join('|')
      : [fold(item.sourceId), fold(item.title), fold(item.entry), fold(item.quote), String(item.page ?? '')].join('|');
    const prior = evidenceMap.get(key);
    const occurrence = { sourceId: item.sourceId || null, documentId: item.documentId || null, entry: item.entry || null,
      quote: item.quote || null, page: item.page ?? null, retrievedAt: item.retrievedAt || null };
    const sourceIds = [...new Set([...(Array.isArray((item as any).sourceIds) ? (item as any).sourceIds : []), item.sourceId].filter(Boolean))];
    const occurrences = Array.isArray((item as any).evidenceOccurrences) && (item as any).evidenceOccurrences.length
      ? (item as any).evidenceOccurrences : [occurrence];
    if (!prior) evidenceMap.set(key, { ...item, sourceIds, evidenceOccurrences: occurrences } as Evidence);
    else {
      (prior as any).sourceIds = [...new Set([...(Array.isArray((prior as any).sourceIds) ? (prior as any).sourceIds : []), ...sourceIds, prior.sourceId, item.sourceId].filter(Boolean))];
      (prior as any).evidenceOccurrences = [...((prior as any).evidenceOccurrences || []), ...occurrences];
      if (!prior.quote && item.quote) prior.quote = item.quote;
    }
  }
  if (evidenceMap.size < (p.evidence || []).length) flag('duplicate_evidence_rows_collapsed_with_source_provenance');
  p.evidence = [...evidenceMap.values()];
  const episodes = new Map<string, any>();
  for (const original of p.rentalEpisodes || []) {
    const episode = { ...original, evidenceIds: [...new Set(original.evidenceIds || [])] };
    if (episode.period && episode.format && episode.period === episode.format) delete episode.period;
    const repeated = String(episode.format || '').match(/^(.+?)\s+—\s+\1$/u);
    if (repeated) episode.format = repeated[1];
    const key = [fold(episode.from), fold(episode.to), fold(episode.period), fold(episode.format), fold(episode.status)].join('|');
    const prior = episodes.get(key);
    if (!prior) episodes.set(key, episode);
    else prior.evidenceIds = [...new Set([...(prior.evidenceIds || []), ...(episode.evidenceIds || [])])];
  }
  if (episodes.size < (p.rentalEpisodes || []).length) flag('duplicate_rental_episode_metadata_collapsed');
  p.rentalEpisodes = [...episodes.values()];
  const evidenceTextForArea = (p.evidence || []).map(item => String(item.quote || '')).join(' ');
  const buildingArea = Number(p.buildingAreaSqm), dwellingArea = Number(p.areaSqm);
  const explicitBuildingArea = /Building area:\s*[\d'’.,]+\s*m²\s*\(not dwelling area\)/i.test(evidenceTextForArea);
  const equalsBuildingArea = Number.isFinite(dwellingArea) && Number.isFinite(buildingArea) && dwellingArea === buildingArea;
  const exceedsBuildingArea = Number.isFinite(dwellingArea) && Number.isFinite(buildingArea) && buildingArea > 0 && dwellingArea > buildingArea * 1.1 && explicitBuildingArea;
  const annualRateValues = [...evidenceTextForArea.matchAll(/CHF\s*([\d'’.,]+)\s*m²\s*\/\s*(?:Jahr|year)/gi)].map(match => Number(match[1].replace(/[’']/g, '').replace(/,/g, ''))).filter(Number.isFinite);
  const annualRate = annualRateValues.some(value => value === dwellingArea);
  if (p.areaSqm != null && (areaCorrections.has(id) || (explicitBuildingArea && (equalsBuildingArea || exceedsBuildingArea)) || annualRate)) {
    p.areaSqmReported = p.areaSqm; p.areaSqm = null;
    flag(annualRate ? 'price_per_sqm_per_year_misread_as_dwelling_area' : 'dwelling_area_conflicts_with_building_area_or_listing_evidence');
  }
  if (id === 'backup-54e37c9540c46802a4') { p.displayName = '1.5 Zimmer — Wohnung Dorfstrasse 34, 7402 Bonaduz'; p.aliases = []; p.contacts = []; p.roles = []; flag('cross_listing_aliases_and_unlinked_agency_contacts_removed'); }
  if (id === 'rental-61ed9d6abe1823001f') { p.displayName = '1 Zimmer — 7012 Felsberg'; p.aliases = []; p.contacts = []; p.roles = []; flag('foreign_bahnhofstrasse_4_contacts_and_vordere_gasse_aliases_removed'); }
  if (['supplied-20261203-b2-007','supplied-20261203-b2-020','supplied-20261203-b2-042','supplied-20261203-b2-056'].includes(id)) { p.contacts = []; p.roles = []; flag('address_associated_contacts_without_property_relationship_removed'); }
  if (id === 'backup-c2c19ae778135bba78') {
    p.displayName = '4.5 Zimmer — Penthouse Tircal 1, 7013 Domat/Ems'; p.aliases = []; p.contacts = []; p.roles = [];
    if (String(p.buildingYear) === '1900') p.buildingYear = null;
    if (p.buildingContext && String(p.buildingContext.year) === '1900') p.buildingContext = { ...p.buildingContext, year: null };
    flag('municipal_footer_contacts_removed_and_title_aligned_to_evidenced_address');
    flag('gwr_year_1900_default_not_verified');
  }
  if (['backup-a046c32e9f428080f4','backup-f1515bbb028fc8e910'].includes(id)) flag('gwr_single_dwelling_building_class_vs_apartment_listing_requires_review');
  if (id === 'backup-4bf7b86034764cc2eb') { p.displayName = '4.5 Zimmer — Wohnung Via Fravi 5, 7013 Domat/Ems'; flag('display_title_corrected_to_property_specific_evidence_address'); }
  if (id === 'backup-4b983858a468022329' && p.areaSqm != null) { p.areaSqmReported = p.areaSqm; p.areaSqm = null; flag('one_room_120_sqm_outlier_moved_to_reported_area_pending_source_verification'); }
  if (id === 'rental-c4230dde0c24ec16d5') { p.aliases = []; flag('unrelated_fanas_and_other_dwelling_aliases_removed'); }
  if (id === 'backup-5ba762b64d8c18dd63') p.address = 'Grillplatz 10, Grüsch';
  if (id === 'backup-8e467d09c2fe06f5d8') { p.aliases = []; flag('cross_address_muehleweg_aliases_removed'); }
  if (id === 'backup-1ca938dba63c742b70') { for (const contact of p.contacts || []) { const exact = 'https://chalet.myswitzerland.com/holiday-rentals/flims/arcula-57cbc085d93c477fb6bcad28cad60592/'; contact.role = 'booking_intermediary'; contact.directness = 'intermediary_contact'; contact.source = { ...(contact.source || {}), url: exact, title: 'Arcula — property-specific tourism listing' }; contact.sources = [contact.source]; } }
  const addressKeyValue = fold(p.address);
  if (p.localityId === 'malans' && addressKeyValue.includes('jeninserstrasse 41')) {
    p.unitType = 'apartment'; flag('unit_type_corrected_from_apartment_listing_evidence');
  }
  if (['via caguils 16 ab','via la quadra 6','seestrasse 1','brändligasse 36'].some(value => addressKeyValue.includes(value))) {
    flag('aggregated_contacts_require_property_link_review');
  }
  if (['brändligasse 36','frassen 14','reichenauerstrasse 32','via nova 95','vordere gasse 49','ausserdorf 1','mühleweg 4','ober dorf 6','grillplatz 10','aktien 11','hauptstrasse 4','steinbach 1','aegerta 18','via nova 2','kantonsstrasse 31','bildgasse 2'].some(value => addressKeyValue.includes(value)) ||
      /^(?:Excerpt|Objekt ohne Namen)/i.test(String(input.displayName || ''))) {
    flag('audit_duplicate_or_identity_conflict_requires_manual_review');
  }
  p.reviewFlags = [...flags];
  return p;
}

function unitFingerprint(p: CanonicalProperty): string {
  const rooms = p.rooms == null ? '' : String(Number(p.rooms).toFixed(1));
  const area = p.areaSqm == null ? '' : String(Math.round(Number(p.areaSqm)));
  const unit = fold([p.displayName, ...(p.aliases || [])].join(' ')).match(/\b(?:top|whg|apt|nr)\s*[a-z0-9-]+\b/);
  return [rooms, area, unit?.[0] || ''].join('|');
}
function sameUnit(a: CanonicalProperty, b: CanonicalProperty): boolean {
  if (a.propertyId && a.propertyId === b.propertyId) return true;
  if (a.localityId !== b.localityId) return false;
  const au = new Set((a.evidence || []).filter(e => e.identityEligible !== false).map(e => listingIdentityUrl(e.url)).filter(Boolean));
  const sharedListingDetail = (b.evidence || []).some(e => { const u = e.identityEligible === false ? '' : listingIdentityUrl(e.url); return u && au.has(u); });
  if (sharedListingDetail) {
    const aa = addressKey(a), ab = addressKey(b);
    const conflictingAddress = Boolean(aa && ab && aa !== ab);
    const conflictingRooms = a.rooms != null && b.rooms != null && Number(a.rooms) !== Number(b.rooms);
    const conflictingArea = a.areaSqm != null && b.areaSqm != null && Number(a.areaSqm) !== Number(b.areaSqm);
    // A URL copied onto a catalogue/aggregate card must not collapse distinct
    // dwellings when their independently recorded addresses or measurements conflict.
    if (!conflictingAddress && !conflictingRooms && !conflictingArea) return true;
  }
  const ga = dwellingIdentityKey(a), gb = dwellingIdentityKey(b);
  const fa = unitFingerprint(a), fb = unitFingerprint(b);
  const [ar, aaSqm, an] = fa.split('|'), [br, baSqm, bn] = fb.split('|');
  const compatibleSize = (!ar || !br || ar === br) && (!aaSqm || !baSqm || aaSqm === baSqm);
  if (ga && ga === gb && compatibleSize && (!an || !bn || an === bn)) return true;
  const aa = addressKey(a), ab = addressKey(b);
  if (!aa || aa !== ab) return false;
  // Owner rule: identical locality + normalized full address + exact rooms + exact dwelling area
  // is one display property, regardless of title, price, portal URL or unit-label wording.
  // Missing room/area values are never treated as a match.
  const sameMeasuredDwelling = a.rooms != null && b.rooms != null &&
    a.areaSqm != null && b.areaSqm != null &&
    Number(a.rooms) === Number(b.rooms) &&
    Number(a.areaSqm) === Number(b.areaSqm);
  if (sameMeasuredDwelling) return true;
  // Otherwise, require the same explicit unit identifier and compatible characteristics.
  return Boolean(an && bn && an === bn && compatibleSize);
}
function mergeUnique<T>(a: T[] = [], b: T[] = [], key: (v: T) => string): T[] {
  const out = [...a], seen = new Set(out.map(key));
  for (const item of b) { const k = key(item); if (k && !seen.has(k)) { seen.add(k); out.push(item); } }
  return out;
}
function mergeContacts(a: Contact[] = [], b: Contact[] = [], evidence: Evidence[] = []): Contact[] {
  const out: Contact[] = [];
  const fallback = evidence.find(item => item.url);
  const sourceKey = (source: any) => [canonicalUrl(source?.url), fold(source?.title), fold(source?.relation)].join('|');
  for (const contact of [...a, ...b]) {
    const key = [fold(contact.type), fold(contact.value), fold(contact.role), fold(contact.directness)].join('|');
    let existing = out.find(item => [fold(item.type), fold(item.value), fold(item.role), fold(item.directness)].join('|') === key);
    const contactSources = [
      ...(Array.isArray(contact.sources) ? contact.sources : []),
      ...(contact.source ? [contact.source] : [])
    ];
    if (!existing) {
      existing = { ...contact };
      out.push(existing);
    }
    const combinedSources = mergeUnique<any>(existing.sources || (existing.source ? [existing.source] : []), contactSources, sourceKey);
    if (!existing.source?.url && fallback?.url) {
      const fallbackSource = {
        ...(existing.source || {}),
        url: fallback.url,
        title: existing.source?.title || fallback.title || 'Supporting property evidence',
        relation: 'supporting_property_evidence_not_contact_specific'
      };
      existing.source = fallbackSource;
      combinedSources.push(fallbackSource);
      existing.sourceProvenance = 'property_evidence_fallback';
    }
    if (combinedSources.length) {
      existing.sources = mergeUnique<any>([], combinedSources, sourceKey);
      if (!existing.source && existing.sources[0]) existing.source = existing.sources[0];
    }
  }
  return out;
}
function mergeProperty(a: CanonicalProperty, b: CanonicalProperty): CanonicalProperty {
  const evidence = mergeUnique<Evidence>(a.evidence || [], b.evidence || [], e => [canonicalUrl(e.url), fold(e.sourceId), fold(e.quote)].join('|'));
  const contacts = mergeContacts(a.contacts || [], b.contacts || [], evidence);
  const roles = mergeUnique<any>(a.roles || [], b.roles || [], r => [fold(r.name), fold(r.role)].join('|'));
  const aliases = mergeUnique<string>([a.displayName, ...(a.aliases || [])], [b.displayName, ...(b.aliases || [])], fold).filter(x => x !== a.displayName);
  const rentalEpisodes = mergeUnique<any>(a.rentalEpisodes || [], b.rentalEpisodes || [], e => [fold(e.from), fold(e.to), fold(e.format), ...(e.evidenceIds || [])].join('|'));
  return {
    ...a,
    displayName: a.displayName.length >= b.displayName.length ? a.displayName : b.displayName,
    address: a.address || b.address || null, rooms: a.rooms ?? b.rooms ?? null, areaSqm: a.areaSqm ?? b.areaSqm ?? null,
    mapReference: a.mapReference || b.mapReference || null, description: [a.description, b.description].filter(Boolean).sort((x,y) => String(y).length-String(x).length)[0],
    aliases, evidence, contacts, roles, rentalEpisodes,
    reviewFlags: mergeUnique<string>(a.reviewFlags || [], b.reviewFlags || [], x => x),
    recoverySources: mergeUnique<any>(a.recoverySources || [], b.recoverySources || [], x => [fold(x.path), String(x.sectionIndex || ''), fold(x.title)].join('|')),
    status: a.status === 'verified' || b.status === 'verified' ? 'verified' : (a.status || b.status),
    updatedAt: [a.updatedAt,b.updatedAt].filter(Boolean).sort().at(-1) || a.updatedAt
  };
}
export function canonicalizeResidentialPropertyCandidates(input: CanonicalProperty[]): CanonicalProperty[] {
  const rows = (Array.isArray(input) ? input : []).filter(p => p && typeof p.propertyId === 'string' && p.localityId && p.displayName && Array.isArray(p.evidence) && !isAggregateCatalogueRecord(p) && !isBuildingLevelCandidate(p))
    .map(p => normalizeCanonicalProperty({ ...p, unitType: normalizedUnitType(p) }))
    .filter(p => isResidentialUnit(p));
  const result: CanonicalProperty[] = [];
  for (const row of rows) {
    const match = result.find(existing => sameUnit(existing, row));
    if (match) Object.assign(match, normalizeCanonicalProperty(mergeProperty(match, row)));
    else result.push({ ...row, evidence: [...(row.evidence || [])], contacts: [...(row.contacts || [])], roles: [...(row.roles || [])], aliases: [...(row.aliases || [])] });
  }
  for (const row of result) { Object.assign(row, normalizeCanonicalProperty(row)); row.contacts = mergeContacts(row.contacts || [], [], row.evidence || []); }
  for (let i=0;i<result.length;i++) for (let j=i+1;j<result.length;j++) {
    const a=result[i], b=result[j], aa=addressKey(a), ab=addressKey(b);
    if (!aa || aa!==ab || sameUnit(a,b)) continue;
    const [ar,as,an]=unitFingerprint(a).split('|'), [br,bs,bn]=unitFingerprint(b).split('|');
    if (ar && br && ar===br && as && bs && as===bs) {
      for (const row of [a,b]) row.reviewFlags=mergeUnique<string>(row.reviewFlags||[],['possible_duplicate_same_address_and_size'],x=>x);
    }
  }
  return result.sort((a,b) => String(a.localityId || '').localeCompare(String(b.localityId || '')) || String(a.displayName || '').localeCompare(String(b.displayName || ''), 'de-CH'));
}
/**
 * Public canonical registry canonicalizer is preservation-only. Quality checks
 * and identity heuristics live in canonicalizeResidentialPropertyCandidates and
 * must never be used to filter a canonical registry write.
 */
export function canonicalizeResidentialProperties(input: CanonicalProperty[]): CanonicalProperty[] {
  return preserveAllPropertyCards(input);
}

/**
 * Non-destructive registry writer. Existing property IDs are immutable inventory
 * members: this function never applies admission filters or cross-ID deduplication.
 * New evidence is unioned only when the exact same propertyId is encountered.
 */
/** Cards the Owner had removed: listed in the excluded file, never brought back by a rebuild. */
export function ownerRemovedIds(excludedJsonl: string): Set<string> {
  const ids = new Set<string>();
  for (const line of String(excludedJsonl || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { const row = JSON.parse(line); if (row?.exclusion?.removedByOwner) ids.add(String(row.propertyId)); } catch { /* reported by the integrity check */ }
  }
  return ids;
}

export function preserveAllPropertyCards(input: CanonicalProperty[]): CanonicalProperty[] {
  const byId = new Map<string, CanonicalProperty>();
  for (const raw of Array.isArray(input) ? input : []) {
    if (!raw || typeof raw.propertyId !== 'string' || !raw.propertyId) continue;
    const id = String(raw.propertyId);
    const prior = byId.get(id);
    if (!prior) {
      byId.set(id, {
        ...raw,
        evidence: [...(raw.evidence || [])],
        contacts: [...(raw.contacts || [])],
        roles: [...(raw.roles || [])],
        aliases: [...(raw.aliases || [])],
        rentalEpisodes: [...(raw.rentalEpisodes || [])],
        reviewFlags: [...(raw.reviewFlags || [])]
      });
      continue;
    }
    const union = <T>(a: T[] = [], b: T[] = []) => {
      const seen = new Set(a.map(value => JSON.stringify(value)));
      return [...a, ...b.filter(value => { const key = JSON.stringify(value); if (seen.has(key)) return false; seen.add(key); return true; })];
    };
    byId.set(id, {
      ...prior,
      ...Object.fromEntries(Object.entries(raw).filter(([key, value]) =>
        !['evidence','contacts','roles','aliases','rentalEpisodes','reviewFlags'].includes(key) &&
        (prior[key] === null || prior[key] === undefined || prior[key] === '') && value !== null && value !== undefined && value !== ''
      )),
      evidence: union(prior.evidence || [], raw.evidence || []),
      contacts: union(prior.contacts || [], raw.contacts || []),
      roles: union(prior.roles || [], raw.roles || []),
      aliases: union(prior.aliases || [], raw.aliases || []),
      rentalEpisodes: union(prior.rentalEpisodes || [], raw.rentalEpisodes || []),
      reviewFlags: union(prior.reviewFlags || [], raw.reviewFlags || [])
    } as CanonicalProperty);
  }
  return [...byId.values()].sort((a,b) =>
    String(a.localityId || '').localeCompare(String(b.localityId || '')) || String(a.displayName || '').localeCompare(String(b.displayName || ''), 'de-CH')
  );
}

function completeCanonicalPropertyShape(properties: CanonicalProperty[]): string[] {
  const fields = [...new Set(properties.flatMap(property => Object.keys(property)))].sort();
  const defaults = new Map<string, unknown>();
  for (const field of fields) {
    const sample = properties.map(property => property[field]).find(value => value !== null && value !== undefined);
    defaults.set(field, Array.isArray(sample) ? [] : null);
  }
  for (const property of properties) {
    for (const field of fields) {
      if (property[field] === undefined) property[field] = Array.isArray(defaults.get(field)) ? [] : null;
    }
  }
  return fields;
}

export function renderCanonicalPropertyCardsHtml(properties: CanonicalProperty[]): string {
  const localityNames = new Map(IMMOGR_LOCALITIES.map(item => [item.id, item.name]));
  const displayCards = (Array.isArray(properties) ? properties : []).map(property => ({
    ...property, id: property.propertyId, title: property.displayName,
    locality: localityNames.get(property.localityId) || property.localityId,
    priceText: property.priceText || null, status: property.status || property.reviewStatus || null,
    excerpt: property.description || null,
    contacts: (property.contacts || []).filter(contact => contact.type && contact.value).map(contact => ({ ...contact, type: String(contact.type), value: String(contact.value) }))
  }));
  return renderPropertyCardsHtml(displayCards, IMMOGR_LOCALITIES);
}

function markdownFields(section: string): Record<string,string> {
  const fields: Record<string,string> = {};
  for (const line of section.split(/\r?\n/)) {
    const match = line.match(/^- \*\*(.+?):\*\* (.*)$/);
    if (match) fields[match[1]] = match[2].trim();
  }
  return fields;
}
function isNotRecorded(value: unknown): boolean {
  return !String(value ?? '').trim() || /^(not recorded|n\/a|—|-|unknown)$/i.test(String(value).trim());
}
function parseMarkdownNumber(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
/** Restores every identifiable residential card from the immutable 401-card user-facing backup. */
export function propertyCardsArchiveMarkdownToResidentialProperties(markdown: string, localityNames: Map<string,string>) {
  const localityByName = new Map([...localityNames.entries()].map(([id,name]) => [fold(name), id]));
  const sections = String(markdown || '').split(/^## /m).slice(1);
  const properties: CanonicalProperty[] = [];
  const excluded: any[] = [];
  for (let index = 0; index < sections.length; index++) {
    const section = sections[index];
    const lines = section.split(/\r?\n/);
    const displayName = String(lines[0] || '').trim();
    const fields = markdownFields(section);
    const localityName = fields.Locality || '';
    const localityId = localityByName.get(fold(localityName)) || '';
    const rawType = String(fields['Property type'] || '').trim().toLowerCase();
    const description = String(fields.Description || '');
    const characteristics = String(fields.Characteristics || '');
    let unitType = rawType === 'apartment' || rawType === 'house' || rawType === 'chalet' ? rawType : 'unknown';
    if (unitType === 'unknown') unitType = normalizedUnitType({ unitType, displayName, description, evidence: [{ quote: characteristics }] });
    const rawAddress = fields['Property address'] || '';
    const address = isNotRecorded(rawAddress) ? null : rawAddress;
    const roomMatch = characteristics.match(/(\d+(?:[.,]\d+)?)\s*(?:rooms?|zimmer)\b/i);
    const areaMatch = characteristics.match(/(\d+(?:[.,]\d+)?)\s*m²/i);
    const rooms = roomMatch ? parseMarkdownNumber(roomMatch[1]) : null;
    const areaSqm = areaMatch ? parseMarkdownNumber(areaMatch[1]) : null;
    const sourceUrls = [...new Set([...section.matchAll(/\[[^\]]+\]\((https?:\/\/[^)\s]+)\)/g)].map(match => canonicalUrl(match[1])).filter(Boolean))];
    const sourceTitle = (section.match(/\[([^\]]+)\]\(https?:\/\//) || [])[1] || 'Recovered archive evidence';
    const lastChecked = fields['Last checked'] || null;
    const contactText = String(fields['Public contacts'] || '');
    const contactSourceUrl = sourceUrls[0] || '';
    const contactRole = /hausverwaltung|liegenschaftsverwaltung|property.?management|verwaltung/i.test(contactText) ? 'property_manager'
      : /listing_agency|agency|agentur|makler|broker/i.test(contactText) ? 'agency'
      : /tourismusbüro|tourist.?office|guest.?information|verkehrsverein/i.test(contactText) ? 'tourism_office'
      : /gastgeber|host/i.test(contactText) ? 'host'
      : /eigentümer|eigentumer|(?:^|[^a-z])owner(?:$|[^a-z])|(?:^|[^a-z])landlord(?:$|[^a-z])|vermieter/i.test(contactText) ? 'owner_landlord'
      : 'public_contact_role_unverified';
    const contactDirectness = ['property_manager','agency','tourism_office'].includes(contactRole) ? 'intermediary_contact'
      : contactRole === 'host' ? 'direct_host_contact'
      : contactRole === 'owner_landlord' ? 'direct_owner_contact'
      : /historic_public_listing/i.test(contactText) ? 'historical_public_contact'
      : 'public_contact_role_unverified';
    const contacts: Contact[] = [];
    const emails = contactText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
    for (const value of emails) contacts.push({
      type: 'email', value, role: contactRole, directness: contactDirectness,
      source: { url: contactSourceUrl || null, title: sourceTitle },
      confidence: 'unassessed', reviewStatus: 'requires_confirmation'
    });
    // Swiss and nearby international formats, including +41 (0)xx and +49 numbers.
    const phones = contactText.match(/(?:\+|00)\s*\d{1,3}\s*(?:\(0\)\s*)?\d[\d\s()./-]{5,}\d|(?<!\d)0\d{1,3}[\d\s()./-]{5,}\d/g) || [];
    for (const value of phones) contacts.push({
      type: 'phone', value: value.replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, ''), role: contactRole, directness: contactDirectness,
      source: { url: contactSourceUrl || null, title: sourceTitle },
      confidence: 'unassessed', reviewStatus: 'requires_confirmation'
    });
    const otherParties = String(fields['Other parties'] || '');
    const roles = isNotRecorded(otherParties) ? [] : otherParties.split(/\s*;\s*/).map((party) => {
      const parts = party.split(/\s+[—–-]\s+/);
      const name = (parts[0] || '').trim();
      const descriptionText = parts.slice(1,2).join(' — ');
      const contactAddress = parts.length > 2 ? parts.slice(2).join(' — ').trim() : null;
      const role = /hausverwaltung|liegenschaftsverwaltung|verwaltung|property.?management|manager/i.test(descriptionText) ? 'property_manager'
        : /agency|agentur|immobilienmakler|broker|makler/i.test(descriptionText) ? 'agency'
        : /tourismus|tourist.?office|guest.?information/i.test(descriptionText) ? 'tourism_office'
        : /host|gastgeber/i.test(descriptionText) ? 'host'
        : /proprietor|owner|eigentümer|eigentumer|vermieter/i.test(descriptionText) ? 'historical_proprietor_label_unverified'
        : 'historical_contact_or_party_unverified';
      return { name, role, confidence: 'unassessed', sourceUrl: contactSourceUrl || null, contactAddress, note: descriptionText || 'Recovered from the 401-card backup; role not independently verified.' };
    }).filter(role => role.name);
    const rentalHistory = String(fields['Rental history'] || '');
    const reviewRaw = String(fields['Research review status'] || '');
    const reviewStatus = reviewRaw.split(/[·|]/)[0].trim() || 'requires_confirmation';
    const coordMatch = characteristics.match(/LV95 entrance coordinates:\s*([0-9.,]+)\s*,\s*([0-9.,]+)/i);
    const evidence: Evidence[] = sourceUrls.map((url) => ({
      sourceId: 'property-cards-archive-401-section-' + (index + 1),
      url, title: sourceTitle, quote: [displayName, address || '', characteristics, description].filter(Boolean).join(' · ').slice(0,1800),
      retrievedAt: lastChecked, confidence: 'unassessed', identityEligible: false,
      sourceType: 'recovery_backup_reference'
    }));
    if (!evidence.length) evidence.push({
      sourceId: 'property-cards-archive-401-section-' + (index + 1),
      title: sourceTitle, quote: section.slice(0,1800), retrievedAt: lastChecked,
      confidence: 'unassessed', identityEligible: false, sourceType: 'recovery_backup_snapshot'
    });
    const property: CanonicalProperty = {
      propertyId: 'backup-' + createHash('sha256').update([localityId, index + 1, displayName, address || '', rooms ?? '', areaSqm ?? ''].join('|')).digest('hex').slice(0,18),
      localityId, displayName, unitType, address, rooms, areaSqm,
      priceText: fields['Price / rate'] || null,
      description,
      contacts, roles, aliases: [], evidence,
      rentalEpisodes: isNotRecorded(rentalHistory) ? [] : [{
        period: rentalHistory, format: rentalHistory, status: 'historical_unverified',
        evidenceIds: evidence.map(item => item.sourceId)
      }],
      reviewStatus, reviewStatusRaw: reviewRaw,
      status: reviewStatus, registryStatus: 'recovered_from_backup_requires_review',
      updatedAt: lastChecked,
      buildingContext: {
        year: (characteristics.match(/Building year:\s*([^·]+)/i) || [])[1]?.trim() || null,
        buildingAreaText: (characteristics.match(/Building area:\s*([^·]+)/i) || [])[1]?.trim() || null,
        floors: (characteristics.match(/Building floors:\s*([^·]+)/i) || [])[1]?.trim() || null,
        category: (characteristics.match(/Building category:\s*([^·]+)/i) || [])[1]?.trim() || null,
        class: (characteristics.match(/Building class:\s*([^·]+)/i) || [])[1]?.trim() || null
      },
      mapReference: coordMatch ? 'LV95 entrance coordinates: ' + coordMatch[1] + ', ' + coordMatch[2] : null,
      buildingYear: (characteristics.match(/Building year:\s*([^·]+)/i) || [])[1]?.trim() || null,
      buildingAreaSqm: parseMarkdownNumber((characteristics.match(/Building area:\s*([0-9]+(?:[.,][0-9]+)?)/i) || [])[1]),
      buildingFloors: (characteristics.match(/Building floors:\s*([^·]+)/i) || [])[1]?.trim() || null,
      buildingCategoryText: (characteristics.match(/Building category:\s*([^·]+)/i) || [])[1]?.trim() || null,
      buildingClassText: (characteristics.match(/Building class:\s*([^·]+)/i) || [])[1]?.trim() || null,
      recoverySources: [{ path: 'data/immogr/recovery/PROPERTY_CARDS_ARCHIVE_401.original.md', sectionIndex: index + 1, title: displayName }],
      reviewFlags: [
        ...(!address ? ['recovered_without_property_address'] : []),
        ...(reviewStatus !== 'verified' ? ['recovered_from_backup_requires_review'] : []),
        ...(rentalHistory && /2015|2016|historical|brochure/i.test(rentalHistory) ? ['historical_listing_current_status_unverified'] : [])
      ],
      backupCharacteristics: characteristics,
      backupOtherParties: otherParties,
      backupRentalHistory: rentalHistory
    };
    if (!localityId) {
      excluded.push({ sectionIndex: index + 1, title: displayName, reason: 'locality_not_in_target_localities' });
    } else if (unitType === 'unknown') {
      excluded.push({ sectionIndex: index + 1, title: displayName, localityId, reason: 'unit_type_unidentified_preserved_in_original_backup' });
    } else if (!isResidentialUnit(property)) {
      excluded.push({ sectionIndex: index + 1, title: displayName, localityId, reason: 'non_residential_or_not_an_independent_dwelling' });
    } else {
      properties.push(property);
    }
  }
  return { properties, totalCards: sections.length, excluded };
}

function legacyContact(value: string, type: 'email'|'phone', url: string) {
  return { type, value, role: 'Public contact captured from legacy listing; ownership/landlord status unverified.', directness: 'source_contact', source: { url, title: 'Legacy saved listing' }, confidence: 'unassessed', reviewStatus: 'requires_confirmation' };
}
export function legacyCardsToResidentialProperties(cards: any[], localityIds: Map<string,string>): CanonicalProperty[] {
  const rows: CanonicalProperty[] = [];
  for (const card of Array.isArray(cards) ? cards : []) {
    const url = canonicalUrl(card?.url); const localityId = String(card?.localityId || '');
    if (!url || !localityIds.has(localityId) || !String(card?.title || '').trim()) continue;
    const host = (() => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } })();
    if (/(^|\.)(duckduckgo|google|bing|yandex|ecosia)\./i.test(host) || /at\s+(duckduckgo|google|bing)\b/i.test(String(card.title))) continue;
    const text = String(card.excerpt || '');
    const unitText = card.title+' '+text;
    const unitType = /chalet/i.test(unitText) ? 'chalet' : /walserhaus|maiensäss|maiensaess|ferienhaus|einfamilienhaus|wohnhaus|\bhaus\b/i.test(unitText) ? 'house' : /wohnung|apartment|appartement|studio|flat|ferienwohnung|maisonette/i.test(unitText) ? 'apartment' : 'unknown';
    const property: CanonicalProperty = {
      propertyId: 'legacy-' + createHash('sha256').update(url).digest('hex').slice(0,18), localityId,
      displayName: String(card.title).trim(), unitType, address: null, rooms: card.rooms ?? null, areaSqm: null,
      evidence: [...new Set([url, ...(Array.isArray(card.sourceUrls) ? card.sourceUrls : [])].map(canonicalUrl).filter(Boolean))]
        .map(sourceUrl => ({ sourceId: String(card.sourceId || 'legacy'), url: sourceUrl, title: String(card.title), quote: text.slice(0,1200), retrievedAt: card.fetchedAt || card.lastSeenAt || null, confidence: 'unassessed' })),
      contacts: [...(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).map(v => legacyContact(v, 'email', url)),
        ...(text.match(/(?:\+41|0)\s*[0-9][0-9\s./-]{7,}/g) || []).map(v => legacyContact(v.replace(/\s+/g,' ').trim(), 'phone', url))],
      roles: [], rentalEpisodes: [], aliases: [], description: text.slice(0,1200), status: 'legacy_import_requires_review', updatedAt: card.lastSeenAt || card.fetchedAt
    };
    if (unitType !== 'unknown' && isResidentialUnit(property)) rows.push(property);
  }
  return rows;
}


/** Rebuild the persisted, single-source-of-truth registry from ingestion staging archives. */
async function enrichArchivedPropertyContacts(properties: CanonicalProperty[], root: string) {
  const documentsByLocality = new Map<string, any[]>();
  for (const locality of IMMOGR_LOCALITIES) {
    const file = path.join(root, 'data/immogr/archive', locality.id, 'documents.jsonl');
    let content = '';
    try { content = await readFile(file, 'utf8'); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    const docs: any[] = [];
    for (const line of content.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try { const doc = JSON.parse(line); if (doc?.documentId) docs.push(doc); } catch {}
    }
    documentsByLocality.set(locality.id, docs);
  }

  const phonePattern = /(?:\+|00)\s*\d{1,3}\s*(?:\(0\)\s*)?\d[\d\s()./-]{5,}\d|(?<!\d)0\d{1,3}[\d\s()./-]{5,}\d/g;
  const phoneLinePattern = /(?:\+|00)\s*\d{1,3}\s*(?:\(0\)\s*)?\d[\d\s()./-]{5,}\d|(?<!\d)0\d{1,3}[\d\s()./-]{5,}\d/i;
  const emailPattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const scannerDirectness = new Set(['intermediary_contact','direct_host_contact','direct_owner_contact','public_contact_role_unverified']);
  for (const property of properties) {
    const docs = documentsByLocality.get(property.localityId) || [];
    // A postcode and town name a whole place, not a flat: the commune's own phone must not become the flat's contact.
    const placeOnly = (value: string) => /^(?:\d+(?:[.,]\d+)? Zimmer — )?7\d{3} [^\d,]+$/.test(value);
    const anchors = [...new Set([
      property.displayName, ...((property.aliases || []).length <= 3 ? (property.aliases || []) : []), property.address,
      String(property.address || '').split(',')[0]
    ].map(value => String(value || '').trim()).filter(value => value.length >= 8 && !placeOnly(value)))];
    if (!docs.length) continue;
    const contacts = property.contacts || (property.contacts = []);
    const evidence = property.evidence || (property.evidence = []);
    for (const doc of docs) {
      let fullText = String(doc.extractedText || doc.text || '');
      if (!fullText && doc.textPath) {
        try { fullText = await readFile(path.join(root, String(doc.textPath)), 'utf8'); } catch {}
      }
      if (!fullText) continue;
      // A page of many offers names nobody for this flat; numbers already on the card stay (D-IMMOGR-088).
      const listPage = isListPage(doc.url);
      const validKeys = new Set<string>();
      let matchedContexts = 0;
      for (const anchor of anchors) {
        let pos = 0;
        while (matchedContexts < 8) {
          const at = fullText.toLocaleLowerCase('de-CH').indexOf(anchor.toLocaleLowerCase('de-CH'), pos);
          if (at < 0) break;
          const lineStart = fullText.lastIndexOf('\n', Math.max(0, at - 1)) + 1;
          const lineEndRaw = fullText.indexOf('\n', at);
          const lineEnd = lineEndRaw < 0 ? fullText.length : lineEndRaw;
          const currentLine = fullText.slice(lineStart, lineEnd);
          const afterLines = fullText.slice(lineEnd + 1).split(/\r?\n/);
          const nextLine = afterLines[0] || '';
          const roleLine = /hausverwaltung|liegenschaftsverwaltung|verwaltung|agentur|immobilien|makler|gastgeber|host|vermieter|eigentümer/i.test(nextLine);
          const isContactLine = (line: string) => /@|https?:\/\/|www\.|telefon|tel\.?|phone|e-?mail|email|kontakt|ansprechpartner/i.test(line) || phoneLinePattern.test(line);
          let context = currentLine;
          if (roleLine) {
            context += '\n' + nextLine;
            for (const line of afterLines.slice(1,4)) {
              if (!isContactLine(line)) break;
              context += '\n' + line;
            }
          } else if (isContactLine(nextLine) && !/^\s*(?:\d+\.|[-•])\s/.test(nextLine)) {
            context += '\n' + nextLine;
          }
          const phones = [...new Set(context.match(phonePattern) || [])];
          const emails = [...new Set(context.match(emailPattern) || [])];
          if (phones.length || emails.length) {
            const role = /hausverwaltung|liegenschaftsverwaltung|property.?management|bewirtschaftung|verwaltung/i.test(context) ? 'property_manager'
              : /immobilienagentur|agentur|agency|makler|broker|vermittlung/i.test(context) ? 'agency'
              : /tourismusbüro|tourist.?office|guest.?information|verkehrsverein/i.test(context) ? 'tourism_office'
              : /gastgeber|host/i.test(context) ? 'host'
              : /eigentümer|eigentumer|(?:^|[^a-z])owner(?:$|[^a-z])|(?:^|[^a-z])landlord(?:$|[^a-z])|vermieter/i.test(context) ? 'owner_landlord'
              : 'public_contact_role_unverified';
            const directness = ['property_manager','agency','tourism_office'].includes(role) ? 'intermediary_contact'
              : role === 'host' ? 'direct_host_contact'
              : role === 'owner_landlord' ? 'direct_owner_contact'
              : 'public_contact_role_unverified';
            const source = { url: doc.url || null, title: doc.title || 'Archived locality document', documentId: doc.documentId };
            let added = false;
            for (const value of listPage ? [] : phones) {
              const normalized = value.replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '');
              const key = ['phone', normalized.toLowerCase()].join('|');
              validKeys.add(key);
              if (contacts.some(contact => String(contact.type || '').toLowerCase() === 'phone' && String(contact.value || '').replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '').toLowerCase() === normalized.toLowerCase())) continue;
              contacts.push({ type:'phone', value:normalized, role, directness, source, confidence:'medium', reviewStatus:'requires_confirmation' });
              added = true;
            }
            for (const value of listPage ? [] : emails) {
              const normalized = value.toLowerCase();
              const key = ['email', normalized].join('|');
              validKeys.add(key);
              if (contacts.some(contact => String(contact.type || '').toLowerCase() === 'email' && String(contact.value || '').toLowerCase() === normalized)) continue;
              contacts.push({ type:'email', value:normalized, role, directness, source, confidence:'medium', reviewStatus:'requires_confirmation' });
              added = true;
            }
            if (added) {
              const alreadyEvidenced = evidence.some(item => item.documentId === doc.documentId || (doc.url && item.url === doc.url));
              if (!alreadyEvidenced) evidence.push({
                sourceId: doc.sourceId || doc.documentId, documentId: doc.documentId, url: doc.url || null,
                title: doc.title || 'Archived locality document', entry: anchor,
                quote: context.slice(0, 1400), publishedAt: doc.publishedAt || null,
                retrievedAt: doc.retrievedAt || null, confidence:'medium',
                sourceType:'archived_property_contact_context', identityEligible:false
              });
            }
            matchedContexts++;
          }
          pos = at + anchor.length;
        }
        if (matchedContexts >= 8) break;
      }
      // Remove contacts added by the earlier broad-window scanner if the exact entry
      // context does not support them. Other imported/source-specific contacts stay intact.
      for (let i=contacts.length-1;i>=0;i--) {
        const contact=contacts[i];
        if (contact.source?.documentId !== doc.documentId || contact.confidence !== 'medium' || !scannerDirectness.has(contact.directness)) continue;
        const type=String(contact.type || '').toLowerCase();
        const value=String(contact.value || '').replace(/\s+/g,' ').trim().replace(/[.,;:]+$/,'').toLowerCase();
        if (!validKeys.has([type,value].join('|'))) contacts.splice(i,1);
      }
      if (!matchedContexts && placeOnly(String(property.address || '').trim())) {
        for (let i=evidence.length-1;i>=0;i--) if (evidence[i].documentId === doc.documentId && evidence[i].sourceType === 'archived_property_contact_context') evidence.splice(i,1);
      }
    }
  }
}

export async function buildCanonicalRegistryFromCheckout(root = process.cwd()) {
  const directory = path.join(root, 'data/immogr/registry');
  let previousManifest: any = null;
  try { previousManifest = JSON.parse(await readFile(path.join(directory, 'manifest.json'), 'utf8')); } catch {}
  let existingText = '';
  try { existingText = await readFile(path.join(directory, 'properties.jsonl'), 'utf8'); } catch {}
  const existingCanonical: CanonicalProperty[] = [];
  for (const line of existingText.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { const row = JSON.parse(line); if (row?.propertyId) existingCanonical.push(row); } catch {}
  }
  const staged: CanonicalProperty[] = [];
  for (const locality of IMMOGR_LOCALITIES) {
    const file = path.join(root, 'data/immogr/archive', locality.id, 'properties.jsonl');
    let text = '';
    try { text = await readFile(file, 'utf8'); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (row?.localityId === locality.id && typeof row.propertyId === 'string' && Array.isArray(row.evidence)) staged.push(row);
      } catch { /* malformed staging rows are excluded and remain in source archives for repair */ }
    }
  }
  let removedText = '';
  try { removedText = await readFile(path.join(directory, 'excluded-properties.jsonl'), 'utf8'); } catch {}
  const removed = ownerRemovedIds(removedText);
  const kept = (row: CanonicalProperty) => !removed.has(String(row.propertyId));
  const allCanonicalInputs = [...existingCanonical, ...staged].filter(kept);
  const uniqueRows = (rows: CanonicalProperty[]) => [...new Map(rows.map(row => [String(row.propertyId || row.displayName), row])).values()];
  const aggregateRows = uniqueRows(allCanonicalInputs.filter(isAggregateCatalogueRecord));
  const aggregateById = new Map<string, CanonicalProperty>();
  for (const row of aggregateRows) aggregateById.set(row.propertyId || row.displayName, row);
  const aggregateExcludedAt = new Date().toISOString();
  let previousExcludedText = '';
  try { previousExcludedText = await readFile(path.join(directory, 'excluded-properties.jsonl'), 'utf8'); } catch {}
  const excludedById = new Map<string, any>();
  for (const line of previousExcludedText.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { const row = normalizeReviewStrings(JSON.parse(line)); excludedById.set(String(row.propertyId || row.displayName), row); } catch {}
  }
  for (const row of aggregateById.values()) excludedById.set(String(row.propertyId || row.displayName), {
    ...row,
    exclusion: {
      reason: 'Aggregate catalogue extraction combined multiple independent properties into one record; retained for audit and excluded from runtime cards.',
      excludedAt: aggregateExcludedAt,
      preservedFromCanonicalRegistry: true
    }
  });
  const knownNonResidential = uniqueRows(allCanonicalInputs.filter(hasNonResidentialBuildingContext));
  const knownBuildingLevel = uniqueRows(allCanonicalInputs.filter(isBuildingLevelCandidate));
  const rejectedIds = new Set(['legacy-3bf89cc2633e2fcd92']);
  const isRejected = (row: CanonicalProperty) => rejectedIds.has(String(row.propertyId || '')) ||
    (row.localityId === 'grusch' && /7215 Fanas/i.test([row.displayName,row.address].join(' '))) ||
    (/Ferienwohnung Caluori/i.test(String(row.displayName || '')) && !row.address);
  const knownRejected = uniqueRows(allCanonicalInputs.filter(isRejected));
  for (const row of knownRejected) excludedById.set(String(row.propertyId || row.displayName), normalizeReviewStrings({ ...row, exclusion: { reason: row.localityId === 'grusch' ? 'Property belongs to Fanas, outside the configured Grüsch locality section; retained for audit.' : 'Addressless duplicate accommodation row with tourism-office-only contact evidence; not a separate identified dwelling.', excludedAt: aggregateExcludedAt, preservedFromCanonicalRegistry: true } }));
  for (const row of knownNonResidential) excludedById.set(String(row.propertyId || row.displayName), {
    ...row,
    exclusion: {
      reason: 'Official building category/class identifies a hotel, collective accommodation or non-residential building rather than an independent dwelling.',
      excludedAt: aggregateExcludedAt,
      preservedFromCanonicalRegistry: true
    }
  });
  const eligibleExisting = existingCanonical.filter(row => !isAggregateCatalogueRecord(row) && !hasNonResidentialBuildingContext(row) && !isBuildingLevelCandidate(row) && !isRejected(row));
  const eligibleStaged = staged.filter(row => !isAggregateCatalogueRecord(row) && !hasNonResidentialBuildingContext(row) && !isBuildingLevelCandidate(row) && !isRejected(row));
  // Absolute preservation: no admission filter or cross-ID merge may remove a saved card.
  const properties = preserveAllPropertyCards([...existingCanonical, ...staged].filter(kept));
  const preservedIds = new Set(properties.map(row => String(row.propertyId)));
  const missingSavedIds = existingCanonical.filter(kept).filter(row => !preservedIds.has(String(row.propertyId))).map(row => String(row.propertyId));
  if (missingSavedIds.length) throw new Error('IMMOGR_CARD_PRESERVATION_INVARIANT_VIOLATION: ' + missingSavedIds.join(','));
  // Do not infer owner/landlord from phrases such as "ownership unverified".
  // Use a named role from the card where available; otherwise keep the contact unclassified.
  for (const property of properties) {
    const roles = property.roles || [];
    for (const contact of property.contacts || []) {
      if (contact.role !== 'owner_landlord' || contact.directness !== 'direct_owner_contact') continue;
      if (roles.some(role => role.role === 'host')) {
        contact.role = 'host'; contact.directness = 'direct_host_contact';
      } else if (roles.some(role => role.role === 'agency')) {
        contact.role = 'agency'; contact.directness = 'intermediary_contact';
      } else if (roles.some(role => role.role === 'property_manager')) {
        contact.role = 'property_manager'; contact.directness = 'intermediary_contact';
      } else {
        contact.role = 'public_contact_role_unverified'; contact.directness = 'public_contact_role_unverified';
      }
    }
  }
  await enrichArchivedPropertyContacts(properties, root);
  // Every card keeps the date the agent found it, so later updates cannot move it (D-IMMOGR-085).
  for (const property of properties as Array<CanonicalProperty & { discoveredAt?: string | null }>) {
    const found = property.discoveredAt ? null : cardAddedAt(property as unknown as PropertyCardInput);
    if (found != null) property.discoveredAt = new Date(found).toISOString();
  }
  let correctionText = '';
  try { correctionText = await readFile(path.join(directory, 'corrections.jsonl'), 'utf8'); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const tidied = tidyRegistry(properties, correctionText.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line) as Correction));
  properties.splice(0, properties.length, ...tidied.rows as CanonicalProperty[]);
  // A duplicate merged into another card stays on file here and is never brought back.
  for (const { card, into, reason } of tidied.merged) excludedById.set(String(card.propertyId), {
    ...card, exclusion: { removedByOwner: true, mergedInto: into, reason, excludedAt: aggregateExcludedAt }
  });
  const archivePath = path.join(directory, 'removed-contacts.jsonl');
  let archived = '';
  try { archived = await readFile(archivePath, 'utf8'); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const filed = new Set(archived.split(/\r?\n/).filter(Boolean).flatMap(line => {
    const row = JSON.parse(line);
    return (row.contacts || []).map((item: { type: string; value: string }) => row.propertyId + '|' + contactKey(item.type, item.value));
  }));
  const fresh = tidied.removed.map(row => ({ ...row, contacts: row.contacts.filter(item => !filed.has(row.propertyId + '|' + contactKey(item.type, item.value))) })).filter(row => row.contacts.length);
  if (fresh.length) await writeFile(archivePath, archived + fresh.map(row => JSON.stringify({ ...row, removedAt: aggregateExcludedAt })).join('\n') + '\n', 'utf8');
  const canonicalPropertyFields = completeCanonicalPropertyShape(properties);
  await mkdir(directory, { recursive: true });
  const jsonl = properties.map(property => JSON.stringify(property)).join('\n') + (properties.length ? '\n' : '');
  await writeFile(path.join(directory, 'properties.jsonl'), jsonl, 'utf8');
  const excludedJsonl = [...excludedById.values()].map(row => JSON.stringify(row)).join('\n') + (excludedById.size ? '\n' : '');
  await writeFile(path.join(directory, 'excluded-properties.jsonl'), excludedJsonl, 'utf8');
  const summary = {
    schemaVersion: 1, registryType: 'immogr-canonical-residential-property-registry',
    generatedAt: new Date().toISOString(), localities: IMMOGR_LOCALITIES.length,
    stagedPropertyRecords: staged.length,
    legacyCardsRead: previousManifest?.legacyCardsRead ?? 0,
    legacyResidentialRecordsImported: previousManifest?.legacyResidentialRecordsImported ?? 0,
    backupArchiveCardsRead: previousManifest?.backupArchiveCardsRead ?? 0,
    backupResidentialCardsRecovered: previousManifest?.backupResidentialCardsRecovered ?? 0,
    backupCardsExcludedFromResidentialRegistry: previousManifest?.backupCardsExcludedFromResidentialRegistry ?? 0,
    backupArchivePath: 'data/immogr/recovery/PROPERTY_CARDS_ARCHIVE_401.original.md',
    backupArchiveSha256: previousManifest?.backupArchiveSha256 ?? null,
    backupArchiveUsage: 'audit-only; never read during canonical registry rebuild or runtime rendering',
    canonicalResidentialUnits: properties.length,
    excludedAggregateCatalogueRecords: aggregateById.size,
    excludedKnownContaminatedOrOutOfScopeRecords: knownRejected.length,
    excludedKnownNonResidentialBuildingRecords: knownNonResidential.length,
    excludedBuildingLevelCandidates: knownBuildingLevel.length,
    excludedUnidentifiedRecords: 0,
    restoredUnidentifiedRecords: previousManifest?.restoredUnidentifiedRecords ?? 0,
    excludedNonResidentialOrUnidentifiedLegacyCards: previousManifest?.excludedNonResidentialOrUnidentifiedLegacyCards ?? 0,
    deduplication: 'true listing-detail URL, unique dwelling EWID, or same locality + normalized full address + exact rooms + exact dwelling area; missing room/area values never merge by address; shared agency/search pages, EGID and EGAID alone never merge dwellings',
    canonicalPropertyFieldCount: canonicalPropertyFields.length,
    canonicalPropertyFields,
    canonicalPropertyShape: 'Every JSONL record has the same top-level key set; missing optional arrays are empty arrays and missing scalar/object fields are null.',
    sourceOfTruth: 'data/immogr/registry/properties.jsonl',
    derivedCardOutputs: ['data/immogr-properties-compact.html', 'ImmoGR application screen'],
    retiredCardOutputs: ['data/PROPERTY_CARDS_ARCHIVE_401.md', 'data/immogr-properties-607.html', 'data/immogr/saved-cards.json'],
    excludedRecordsAuditCount: excludedById.size,
    contactPolicy: 'unique type/value per property; preserve all source provenance; remove address-associated directory, footer, parking and unrelated-business contacts unless the property relationship is evidenced'
  };
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
  await writeFile(path.join(root, 'data/immogr-properties-compact.html'), renderCanonicalPropertyCardsHtml(properties), 'utf8');
  return summary;
}
