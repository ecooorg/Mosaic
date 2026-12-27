/**
 * Canonical user-facing ImmoGR property card model.
 * Full evidence remains in the registry; this module defines the canonical compact screen and HTML presentation contract.
 */
import { toEnglishNotes, toEnglishPrice } from './english-notes.ts';

export type PropertyCardInput = {
  id: string;
  title: string;
  locality: string;
  address?: string | null;
  unitType?: string | null;
  rooms?: number | null;
  areaSqm?: number | null;
  areaSqmReported?: number | null;
  buildingTypeLabel?: string | null;
  bedsText?: string | null;
  priceText?: string | null;
  askingRentCHF?: number | null;
  askingRentPeriod?: string | null;
  buildingYear?: string | number | null;
  buildingAreaSqm?: string | number | null;
  buildingFloors?: string | number | null;
  buildingCategoryText?: string | null;
  buildingClassText?: string | null;
  dwellingFloorText?: string | null;
  dwellingStatusText?: string | null;
  mapReference?: string | null;
  reviewFlags?: string[];
  excerpt?: string | null;
  description?: string | null;
  status?: string | null;
  evidence?: Array<{ sourceId?: string; documentId?: string; url?: string; title?: string; entry?: string | null; quote?: string | null; page?: number | null; confidence?: string | null; retrievedAt?: string | null; publishedAt?: string | null; sourceType?: string; feature?: string }>;
  rentalEpisodes?: Array<{ from?: string | null; to?: string | null; format?: string | null }>;
  roles?: Array<{ name?: string | null; role: string; confidence?: string | null; contactAddress?: string | null; note?: string | null; sourceUrl?: string | null; sourceTitle?: string | null; reviewStatus?: string | null }>;
  contacts?: Array<{ type: string; value: string; name?: string | null; contactPerson?: string | null; role?: string | null; directness?: string | null; confidence?: string | null; note?: string | null; reviewStatus?: string | null; source?: { url?: string; title?: string }; sources?: Array<{ url?: string; title?: string }> }>;
  supportingDocuments?: Array<{ id: string; title: string; url: string; excerpt?: string; sourceFamily?: string; pageCount?: number; sha256?: string }>;
  aliases?: string[];
  propertyId?: string;
  localityId?: string;
  [key: string]: any;
};

export type DisplayContact = { type: string; value: string; role: string; directness: string; name?: string; confidence?: string; note?: string; reviewStatus?: string; sourceUrl?: string; sourceTitle?: string };
export type PropertyDisplayModel = {
  title: string;
  locality: string;
  address: string | null;
  rooms: number | null;
  propertyType: string | null;
  characteristics: string[];
  provisionalCharacteristics: Array<{ label: string; value: string; confidence: string; sourceUrl: string | null; note: string | null }>;
  roomsRequiresConfirmation: boolean;
  areaRequiresConfirmation: boolean;
  price: string | null;
  ownerOrLandlord: string[];
  ownerPostalAddresses: Array<{ name: string; address: string }>;
  otherParties: Array<{ name: string; role: string; postalAddress: string | null }>;
  contacts: DisplayContact[];
  rentalHistory: string[];
  marketingStatus: string;
  reviewStatus: string;
  lastChecked: string | null;
  description: string | null;
  propertyUrl: string | null;
  propertyUrlTitle: string | null;
  sources: Array<{ title: string; url: string }>;
  mapUrl: string | null;
};

export const PROPERTY_CARD_DISPLAY_LIMITS = {
  title: 96, address: 120, characteristicItems: 6, characteristicText: 64,
  ownerNames: 2, otherParties: 4, partyName: 64, partyRole: 64, partyAddress: 96,
  contacts: 6, contactValue: 96, contactRole: 52, rentalHistory: 3, rentalHistoryText: 100,
  sources: 4, sourceTitle: 96, description: 240, status: 80
} as const;

export function compactDisplayText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  const normalized = value.replace(/\s+/gu, ' ').trim();
  const points = Array.from(normalized);
  if (points.length <= maxLength) return normalized;
  return points.slice(0, Math.max(0, maxLength - 1)).join('') + '…';
}

const clean = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const result = value.replace(/\s+/gu, ' ').trim();
  return result && !/^(none recorded|not recorded|unknown|n\/?a|null|undefined)$/i.test(result) ? result : null;
};
const roleLabel = (role: string): string => role.trim().toLowerCase().replace(/[_-]+/g, ' ');
const ownerRole = (role: string): boolean => /^(owner|property owner|landlord|lessor)$/.test(roleLabel(role));
const confirmedOwner = (item: { role: string; confidence?: string | null; name?: string | null }): boolean =>
  ownerRole(item.role) && Boolean(clean(item.name)) && ['high', 'confirmed', 'verified'].includes(String(item.confidence || '').toLowerCase());

function cleanPropertyTitle(value: string): string {
  const normalized = value.replace(/\s+/gu, ' ').trim();
  const descriptor = /\s+(?:STANDARD[- ]WOHNUNG|KOMFORT[- ]WOHNUNG|Zufriedenstellende Infrastruktur|Zweckmässige Ausstattung|Funktionalität im Vordergrund|Solider Gesamteindruck|Superior[- ]Kategorie?).*$/iu;
  return compactDisplayText(normalized.replace(descriptor, '').trim(), PROPERTY_CARD_DISPLAY_LIMITS.title);
}


/** Convert Swiss LV95 (EPSG:2056) or LV03 (EPSG:21781) grid coordinates to WGS84. */
export function swissGridToWgs84(easting: number, northing: number, system?: 'LV95' | 'LV03'): { latitude: number; longitude: number } | null {
  if (!Number.isFinite(easting) || !Number.isFinite(northing)) return null;
  const grid = system || (easting >= 2_000_000 ? 'LV95' : 'LV03');
  let y: number, x: number;
  if (grid === 'LV95') {
    if (easting < 2_400_000 || easting > 2_900_000 || northing < 1_000_000 || northing > 1_400_000) return null;
    y = (easting - 2_600_000) / 1_000_000;
    x = (northing - 1_200_000) / 1_000_000;
  } else {
    if (easting < 400_000 || easting > 900_000 || northing < 0 || northing > 400_000) return null;
    y = (easting - 600_000) / 1_000_000;
    x = (northing - 200_000) / 1_000_000;
  }
  const latitude = (16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x
    - 0.0447 * y * y * x - 0.0140 * x * x * x) * 100 / 36;
  const longitude = (2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x
    - 0.0436 * y * y * y) * 100 / 36;
  if (latitude < 45.7 || latitude > 47.9 || longitude < 5.7 || longitude > 10.7) return null;
  return { latitude: Number(latitude.toFixed(6)), longitude: Number(longitude.toFixed(6)) };
}

/** Return a Google Maps URL only for valid Swiss national-grid coordinates. */
export function googleMapsUrlFromSwissGrid(reference: unknown): string | null {
  let easting: number, northing: number, system: 'LV95' | 'LV03' | undefined;
  if (reference && typeof reference === 'object') {
    const value = reference as Record<string, unknown>;
    easting = Number(value.easting ?? value.eastLV95 ?? value.east ?? value.EAST);
    northing = Number(value.northing ?? value.northLV95 ?? value.north ?? value.NORTH);
    const label = String(value.system ?? value.crs ?? value.coordinateSystem ?? '');
    system = /LV03|21781|CH1903(?!\+)/i.test(label) ? 'LV03' : /LV95|2056|CH1903\+/i.test(label) ? 'LV95' : undefined;
  } else {
    const text = String(reference ?? '');
    const match = text.match(/([0-9][0-9'’]*(?:\.[0-9]+)?)\s*[,;]\s*([0-9][0-9'’]*(?:\.[0-9]+)?)/);
    if (!match) return null;
    easting = Number(match[1].replace(/['’]/g, ''));
    northing = Number(match[2].replace(/['’]/g, ''));
    system = /LV03|21781|CH1903(?!\+)/i.test(text) ? 'LV03' : /LV95|2056|CH1903\+/i.test(text) ? 'LV95' : undefined;
  }
  const point = swissGridToWgs84(easting, northing, system);
  if (!point) return null;
  return 'https://www.google.com/maps/search/?api=1&query='
    + encodeURIComponent(point.latitude + ',' + point.longitude);
}


function normalizedUrlMatchText(value: unknown): string {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Accept only known object-detail routes; locality feeds and agency pages are never property links. */
function isPropertyDetailUrl(value: unknown): boolean {
  try {
    const url = new URL(String(value || ''));
    if (!/^https?:$/.test(url.protocol)) return false;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const path = decodeURIComponent(url.pathname).toLowerCase().replace(/\/+$/, '');
    if (!path || /(?:search|suche|trefferliste|matching-list|results|liste|kontakt|contact|impressum|about|agency|agentur|directory|telefonbuch)(?:\/|$)/i.test(path)) return false;

    if (host === 'immoscout24.ch') return /^\/(?:rent|mieten|affittare)\/\d{7,12}$/i.test(path);
    if (host === 'homegate.ch') return /^\/(?:rent|mieten)\/\d{7,12}$/i.test(path);
    if (host === 'comparis.ch' || host === 'en.comparis.ch') return /^\/immobilien\/marktplatz\/details\/show\/\d{6,}$/i.test(path);
    if (host === 'newhome.ch') return /\/detail\/\d{6,}$/i.test(path);
    if (host === 'chalet.myswitzerland.com') return /^\/(?:ferienwohnung|holiday-rentals|location-vacances)\/.+-[a-f0-9]{24,}$/i.test(path);
    if (host === 'graubuenden.ch') return /^\/(?:de\/beherbergung|en\/lodging)\/[a-z0-9-]+$/i.test(path);
    if (host === 'shop.churtourismus.ch') return /^\/[^/]+\/ukv\/(?:house|apartment|holidayhome|ferienwohnung)\/tds[a-z0-9]+$/i.test(path);
    if (host === 'outdooractive.com') return /^\/[^/]+\/accommodation\/.+\/\d{6,}$/i.test(path);
    if (host === 'flatfox.ch') return /^\/(?:[a-z]{2}\/)?(?:flat|wohnung)\/.+\/\d{6,}$/i.test(path);
    if (host === 'tutti.ch' || host === 'anibis.ch') return /^\/[a-z]{2}\/vi\/\d{6,}$/i.test(path);
    if (host === 'lookmove.ch') return /^\/[a-z]{2}\/(?:angebot|annonce)\/.+,\d{6,}$/i.test(path);
    if (host === 'dreamo.ch') return /^\/[a-z]{2}\/o\/.+-\d{6,}$/i.test(path);
    if (host === 'properstar.at' || host === 'properstar.ch') return /^\/(?:objekt|listing|annonce)\/\d{6,}$/i.test(path);
    if (host === 'immomax.ch') return /^\/[a-z]{2}\/listing\/.+-[a-f0-9]{8,}$/i.test(path);
    if (host === 'airbnb.ch' || host === 'airbnb.com') return /^\/rooms\/\d{6,}$/i.test(path);
    if (host === 'shop.flimslaax.com' || host === 'shop.heidiland.com' || host === 'shop.graubuenden.ch') return /\/ukv\/(?:house|apartment|holidayhome|ferienwohnung)\/tds[a-z0-9]+$/i.test(path);
    if (host === 'ortio.ch') return /^\/inserat\/[^/]+-[a-f0-9]{8,}$/i.test(path);
    if (host === 'bestzeitferienwohnungen.ch') return /^\/unterkuenfte\/\d+\/[a-z0-9_-]+$/i.test(path);
    return false;
  } catch { return false; }
}

function propertyDetailPriority(value: string): number {
  const host = new URL(value).hostname.toLowerCase().replace(/^www\./, '');
  if (['immoscout24.ch', 'homegate.ch', 'newhome.ch'].includes(host)) return 0;
  if (host === 'comparis.ch' || host === 'en.comparis.ch') return 2;
  return 1;
}

function evidenceMatchesPropertyAddress(card: PropertyCardInput, item: NonNullable<PropertyCardInput['evidence']>[number]): boolean {
  const evidenceTokens = normalizedUrlMatchText([item.title, item.entry, item.quote].map(value => String(value || '').replace(/str\.(?=\s|,|\d|$)/gi, 'strasse ')).join(' ')).split(/\s+/u);
  const spelled = (value: unknown) => String(value || '').replace(/str\.(?=\s|,|\d|$)/gi, 'strasse ');
  const addressTokens = normalizedUrlMatchText(spelled(card.address)).split(/\s+/u).filter(Boolean);
  const houseNumberIndex = addressTokens.findIndex(token => /^\d+[a-z]?$/i.test(token));
  if (houseNumberIndex >= 0) {
    const houseNumber = addressTokens[houseNumberIndex];
    const streetTokens = addressTokens.slice(0, houseNumberIndex)
      .filter(token => token.length >= 4 && !/^(strasse|street|road|weg|gasse|platz|via|route|rue|chemin)$/i.test(token));
    return Boolean(streetTokens.length) && evidenceTokens.includes(houseNumber) &&
      streetTokens.some(token => evidenceTokens.includes(token));
  }
  const titleTokens = normalizedUrlMatchText(card.title).split(/\s+/u)
    .filter(token => token.length >= 5 && !/^(wohnung|apartment|ferienwohnung|zimmer|chalet|maisonette|house|flat)$/i.test(token));
  return titleTokens.length >= 2 && titleTokens.every(token => evidenceTokens.includes(token));
}

/** Resolve one property-specific page only when its detail URL and address evidence agree. */
function directPropertyPage(card: PropertyCardInput): { url: string; title: string } | null {
  const detail = (card.evidence || []).filter(item => Boolean(item.url) && isPropertyDetailUrl(item.url));
  // A card without a house number came from its advertisement: when it cites only one, that is its page.
  const only = !/\d+\s*[a-z]?\s*,/i.test(String(card.address || '')) && new Set(detail.map(item => String(item.url).replace(/\/$/, ''))).size === 1;
  const candidates = detail.filter(item => only || evidenceMatchesPropertyAddress(card, item)
  ).map(item => {
    const url = String(item.url).replace(/\/$/, '');
    return {
      url,
      title: compactDisplayText(clean(item.entry) || clean(item.title) || 'Property page', PROPERTY_CARD_DISPLAY_LIMITS.sourceTitle),
      priority: propertyDetailPriority(url)
    };
  });
  const unique = [...new Map(candidates.map(item => [item.url, item])).values()];
  if (!unique.length) return null;
  const bestPriority = Math.min(...unique.map(item => item.priority));
  const best = unique.filter(item => item.priority === bestPriority);
  // One advertisement shown on two portals keeps its number: that is one page, not two rivals.
  const oneListing = new Set(best.map(item => /\d{6,}/.exec(item.url)?.[0] || item.url)).size === 1;
  return oneListing ? { url: best[0].url, title: best[0].title } : null;
}

/** How an unconfirmed value reads in the characteristics line. Register identifiers stay in Additional details only. */
const DOUBTFUL_TEXT: Record<string, (value: string) => string> = {
  'Apartment area': value => 'Apartment area: ' + value + ' m²',
  'Building construction year': value => 'Building year: ' + value,
  'Building area (not apartment area)': value => 'Building area: ' + value + ' m² (not dwelling area)',
  'Building floors': value => 'Building floors: ' + value,
  'Possible apartment floor': value => 'Dwelling floor: ' + value,
  'Building category': value => 'Building category: ' + value,
  'Building class': value => 'Building class: ' + value,
  'Last renovation year': value => 'Renovated: ' + value,
  'Possible amenities': value => value
};

/** The card shows “(?)” where the stored price text says “requires confirmation”. */
export function doubtMark(text: string): string {
  return text.replace(/\(period unknown; requires confirmation\)/, '(period unknown) (?)')
    .replace(/\(([^()]+), requires confirmation\)/, '($1) (?)')
    .replace(/\(requires confirmation\)/, '(?)');
}

/** Keep the visible type/characteristics line concise and avoid repeating the separate room-count field. */
export function compactPropertyCharacteristics(
  model: Pick<PropertyDisplayModel, 'propertyType' | 'characteristics'> & Partial<Pick<PropertyDisplayModel, 'provisionalCharacteristics'>>
): string {
  // Unconfirmed values sit in the same line with “(?)”; their sources are in Additional details (D-IMMOGR-090).
  const doubtful = (model.provisionalCharacteristics || []).flatMap(item => {
    const write = DOUBTFUL_TEXT[item.label];
    return write ? [write(item.value) + ' (?)'] : [];
  });
  const items = [model.propertyType, ...model.characteristics.filter(item => !/^\d+(?:[.,]\d+)? rooms$/i.test(item)), ...doubtful]
    .filter((item): item is string => Boolean(item));
  const visible = items.slice(0, PROPERTY_CARD_DISPLAY_LIMITS.characteristicItems)
    .map(item => compactDisplayText(item, PROPERTY_CARD_DISPLAY_LIMITS.characteristicText));
  const omitted = Math.max(0, items.length - visible.length);
  if (omitted) visible.push('+ more ' + omitted);
  return visible.join(' · ');
}

export function toPropertyDisplayModel(card: PropertyCardInput): PropertyDisplayModel {
  const roles = card.roles || [];
  const ownerOrLandlord = [...new Set(roles.filter(confirmedOwner).map(item => clean(item.name) as string))];
  const ownerPostalAddresses = roles.filter(confirmedOwner)
    .map(item => ({ name: clean(item.name) as string, address: clean(item.contactAddress) }))
    .filter(item => Boolean(item.address)) as Array<{ name: string; address: string }>;
  const otherPartyMap = new Map<string, { name: string; role: string; postalAddress: string | null }>();
  for (const item of roles) {
    const name = clean(item.name);
    if (!name || confirmedOwner(item)) continue;
    const party = { name, role: ownerRole(item.role) ? 'unverified owner / landlord' : (roleLabel(item.role) || 'unclassified contact'), postalAddress: clean(item.contactAddress) };
    const key = [name.toLocaleLowerCase('und'), party.role, party.postalAddress || ''].join('|');
    if (!otherPartyMap.has(key)) otherPartyMap.set(key, party);
  }
  const contactMap = new Map<string, DisplayContact>();
  const mergeContact = (candidate: DisplayContact) => {
    const key = [candidate.type, candidate.value.toLocaleLowerCase('und')].join('|');
    const existing = contactMap.get(key);
    if (!existing) { contactMap.set(key, candidate); return; }
    if (!existing.name && candidate.name) existing.name = candidate.name;
    if (!existing.confidence && candidate.confidence) existing.confidence = candidate.confidence;
    if (!existing.note && candidate.note) existing.note = candidate.note;
    if (!existing.reviewStatus && candidate.reviewStatus) existing.reviewStatus = candidate.reviewStatus;
    if (!existing.sourceUrl && candidate.sourceUrl) existing.sourceUrl = candidate.sourceUrl;
    if (!existing.sourceTitle && candidate.sourceTitle) existing.sourceTitle = candidate.sourceTitle;
    if (existing.role === 'unspecified' && candidate.role !== 'unspecified') existing.role = candidate.role;
    if (existing.directness === 'unknown' && candidate.directness !== 'unknown') existing.directness = candidate.directness;
  };
  const displayNameKey = (value: unknown) => {
    const normalized = clean(value);
    return normalized ? normalized.split(/\s+[—–-]\s+/u)[0].toLocaleLowerCase('und') : '';
  };
  for (const item of card.contacts || []) {
    const value = clean(item.value);
    if (!value) continue;
    mergeContact({
      type: roleLabel(item.type), value,
      name: clean(item.name) || clean(item.contactPerson) || undefined,
      role: clean(item.role) || 'unspecified',
      directness: clean(item.directness) || 'unknown',
      confidence: clean(item.confidence) || undefined,
      note: clean(item.note) || undefined,
      reviewStatus: clean(item.reviewStatus) || undefined,
      sourceUrl: clean(item.source?.url) || clean(item.sources?.[0]?.url) || undefined,
      sourceTitle: clean(item.source?.title) || clean(item.sources?.[0]?.title) || undefined
    });
  }
  for (const item of roles) {
    const name = clean(item.name);
    if (!name) continue;
    const nameKey = name.toLocaleLowerCase('und');
    const matchingContact = [...contactMap.values()].find(contact =>
      [contact.name, contact.value].some(value => displayNameKey(value) === nameKey)
    );
    if (matchingContact) {
      if (!matchingContact.confidence && clean(item.confidence)) matchingContact.confidence = clean(item.confidence) || undefined;
      if (!matchingContact.note && clean(item.note)) matchingContact.note = clean(item.note) || undefined;
      if (!matchingContact.reviewStatus && clean(item.reviewStatus)) matchingContact.reviewStatus = clean(item.reviewStatus) || undefined;
      if (!matchingContact.sourceUrl && clean(item.sourceUrl)) matchingContact.sourceUrl = clean(item.sourceUrl) || undefined;
      if (!matchingContact.sourceTitle && clean(item.sourceTitle)) matchingContact.sourceTitle = clean(item.sourceTitle) || undefined;
      if (matchingContact.role === 'unspecified') matchingContact.role = roleLabel(item.role) || 'unclassified contact';
      continue;
    }
    const role = roleLabel(item.role) || 'unclassified contact';
    const eligibleRoles = new Set(['owner landlord','property manager','agency','host','viewing contact','listing contact route','public contact role unverified','address candidate','owner','landlord','property owner','contact person','decision maker','responsible person']);
    const hasRoleEvidence = Boolean(clean(item.sourceUrl) || clean(item.sourceTitle) || clean(item.note) || (clean(item.confidence) && clean(item.confidence) !== 'unassessed'));
    if (!eligibleRoles.has(role) || !hasRoleEvidence) continue;
    const directness = /agency|manager|advertiser|listing|viewing|host|property/.test(role)
      ? 'intermediary_contact' : 'public_contact_unclassified';
    mergeContact({
      type: 'party', value: name, name, role, directness,
      confidence: clean(item.confidence) || 'unassessed',
      note: clean(item.note) || undefined,
      reviewStatus: clean(item.reviewStatus) || undefined,
      sourceUrl: clean(item.sourceUrl) || undefined,
      sourceTitle: clean(item.sourceTitle) || 'Role evidence'
    });
  }
  const fieldEvidence = card.fieldEvidence && typeof card.fieldEvidence === 'object' ? card.fieldEvidence : {};
  const isProvisional = (field: string) => fieldEvidence[field]?.reviewStatus === 'requires_confirmation';
  const provisionalLabels: Record<string, string> = {
    rooms: 'Number of rooms', areaSqm: 'Apartment area', buildingYear: 'Building construction year',
    buildingAreaSqm: 'Building area (not apartment area)', buildingFloors: 'Building floors',
    dwellingFloorText: 'Possible apartment floor', dwellingStatusText: 'GWR dwelling status',
    buildingCategoryText: 'Building category', buildingClassText: 'Building class',
    lastRenovationYear: 'Last renovation year'
  };
  const provisionalCharacteristics: Array<{ label: string; value: string; confidence: string; sourceUrl: string | null; note: string | null }> = [];
  for (const [field, label] of Object.entries(provisionalLabels)) {
    const evidence = fieldEvidence[field];
    const rawValue = (card as any)[field];
    if (evidence?.reviewStatus !== 'requires_confirmation' || rawValue == null || rawValue === '') continue;
    provisionalCharacteristics.push({
      label, value: String(rawValue), confidence: clean(evidence.confidence) || 'unassessed',
      sourceUrl: clean(evidence.source?.url) || clean(evidence.url), note: clean(evidence.note)
    });
  }
  const gwrAttribution = card.officialGwr?.dwellingAttribution;
  if (gwrAttribution?.reviewStatus === 'requires_confirmation') {
    const ewid = card.officialGwr?.identity?.EWID || card.officialGwr?.dwelling?.identity?.EWID;
    provisionalCharacteristics.push({
      label: 'Possible GWR dwelling identification',
      value: ewid ? 'EWID ' + String(ewid) : 'GWR dwelling candidate',
      confidence: clean(gwrAttribution.confidence) || 'unassessed',
      sourceUrl: clean(card.officialGwr?.source?.sourceUrl) || clean(card.officialGwr?.dwelling?.source?.sourceUrl),
      note: clean(gwrAttribution.note) || 'Provisional match; confirmation required.'
    });
  }
  const featureSummary = clean(card.backupCharacteristics)?.match(/Possible features \(requires confirmation\):\s*([^.;]+)\.?/i);
  if (featureSummary) {
    const featureEvidence = (card.evidence || []).find(item => item.sourceType === 'valuation_feature_lead' && item.url);
    provisionalCharacteristics.push({
      label: 'Possible amenities', value: featureSummary[1].trim(), confidence: 'unassessed',
      sourceUrl: clean(featureEvidence?.url), note: 'Keywords found in the source description; amenity presence requires verification.'
    });
  }
  const characteristics = [...new Set([
    card.rooms != null && !isProvisional('rooms') ? String(card.rooms) + ' rooms' : null,
    card.areaSqm != null && !isProvisional('areaSqm') ? String(card.areaSqm) + ' m²' : null,
    card.areaSqmReported != null ? 'Reported area: ' + String(card.areaSqmReported) + ' m² (not confirmed as dwelling area)' : null,
    clean((card as any).registerSummary) ? 'Register, ' + clean((card as any).registerSummary) : null,
    clean(card.bedsText),
    card.buildingYear != null && !isProvisional('buildingYear') ? 'Building year: ' + String(card.buildingYear) : null,
    card.buildingAreaSqm != null && !isProvisional('buildingAreaSqm') ? 'Building area: ' + String(card.buildingAreaSqm) + ' m² (not dwelling area)' : null,
    card.buildingFloors != null && !isProvisional('buildingFloors') ? 'Building floors: ' + String(card.buildingFloors) : null,
    clean(card.buildingCategoryText) && !isProvisional('buildingCategoryText') ? 'Building category: ' + String(card.buildingCategoryText) : null,
    clean(card.buildingClassText) && !isProvisional('buildingClassText') ? 'Building class: ' + String(card.buildingClassText) : null,
    clean(card.dwellingFloorText) && !isProvisional('dwellingFloorText') ? 'Dwelling floor: ' + String(card.dwellingFloorText) : null,
    clean(card.dwellingStatusText) && !isProvisional('dwellingStatusText') ? 'Dwelling register status: ' + String(card.dwellingStatusText) : null
  ].filter((value): value is string => Boolean(value)))];
  const rentalHistory = [...new Set((card.rentalEpisodes || []).map(item => {
    const period = [clean(item.from), clean(item.to)].filter(Boolean).join('–');
    return [period || null, clean(item.format)].filter(Boolean).join(' — ');
  }).filter(Boolean))];
  const sourceMap = new Map<string, { title: string; url: string }>();
  for (const source of card.evidence || []) {
    const url = clean(source.url);
    if (url && /^https?:\/\//i.test(url)) sourceMap.set(url, { title: clean(source.title) || clean(source.entry) || 'Source', url });
  }
  for (const source of card.supportingDocuments || []) {
    const url = clean(source.url);
    if (url && /^https?:\/\//i.test(url)) sourceMap.set(url, { title: clean(source.title) || 'Supporting document', url });
  }
  const lastCheckedValues = (card.evidence || []).map(item => clean(item.retrievedAt)).filter((value): value is string => Boolean(value)).sort();
  const baseReviewStatus = clean(card.status) || 'unknown';
  const reviewStatus = (card.reviewFlags || []).includes('\u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043d\u0438\u0435') ? baseReviewStatus + ' · confirmation required' : baseReviewStatus;
  const period = clean(card.askingRentPeriod);
  const priceLine = formatPriceText(clean(card.priceText) || (card.askingRentCHF != null
    ? 'CHF ' + card.askingRentCHF + (period ? ' / ' + period + ' (requires confirmation)' : ' (period unknown; requires confirmation)')
    : null));
  const price = priceLine && toEnglishPrice(priceLine);
  const knownMarketingStatuses = new Set(['CURRENT_PUBLIC_OFFER_FOUND', 'HISTORICAL_ONLY_IN_SEARCHED_SOURCES', 'CURRENT_STATUS_UNKNOWN']);
  const marketingStatus = knownMarketingStatuses.has(reviewStatus) ? reviewStatus : 'Not assessed in the available source set';
  return {
    title: cleanPropertyTitle(clean(card.title) || 'Untitled property'),
    locality: compactDisplayText(clean(card.locality) || 'Unknown locality', 64),
    address: clean(card.address),
    rooms: card.rooms == null || !Number.isFinite(Number(card.rooms)) ? null : Number(card.rooms),
    propertyType: clean(card.buildingTypeLabel) || clean(card.unitType),
    characteristics,
    provisionalCharacteristics,
    roomsRequiresConfirmation: isProvisional('rooms'),
    areaRequiresConfirmation: isProvisional('areaSqm'),
    price,
    ownerOrLandlord,
    ownerPostalAddresses,
    otherParties: [...otherPartyMap.values()],
    contacts: [...contactMap.values()],
    rentalHistory,
    marketingStatus,
    reviewStatus: compactDisplayText(reviewStatus, PROPERTY_CARD_DISPLAY_LIMITS.status),
    lastChecked: lastCheckedValues.at(-1) || null,
    description: [clean(card.description), clean(card.excerpt)].find(value => Boolean(value) && !/historical accommodation catalogue candidate|additional rental catalogue candidate|sie verwenden einen veralteten browser|exact unit identity.*require review/i.test(String(value)))?.replace(/(?:\s*#{2,})+\s*$/, '') || null,
    propertyUrl: directPropertyPage(card)?.url || null,
    propertyUrlTitle: directPropertyPage(card)?.title || null,
    sources: [...sourceMap.values()],
    mapUrl: googleMapsUrlFromSwissGrid(card.mapReference)
  };
}

function listText<T>(items: T[], limit: number, format: (item: T) => string, separator = '; '): string {
  const visible = items.slice(0, limit).map(format);
  const omitted = Math.max(0, items.length - visible.length);
  if (omitted) visible.push('+' + omitted + ' more (retained in source record)');
  return visible.join(separator);
}

export function renderPropertyCardMarkdown(model: PropertyDisplayModel): string {
  const limits = PROPERTY_CARD_DISPLAY_LIMITS;
  const lines = [
    '## ' + compactDisplayText(model.title, limits.title),
    '- **Locality:** ' + compactDisplayText(model.locality, 64),
    '- **Property address:** ' + (model.address ? compactDisplayText(model.address, limits.address) : 'Not recorded'),
    ...(model.mapUrl ? ['- **Building entrance:** [Open in Google Maps](' + model.mapUrl + ')'] : []),
    '- **Property type and characteristics:** ' + (model.characteristics.length
      ? listText(model.characteristics, limits.characteristicItems, item => compactDisplayText(item, limits.characteristicText), ' · ')
      : 'Not recorded'),
    '- **Provisional characteristics (require confirmation):** ' + (model.provisionalCharacteristics.length
      ? listText(model.provisionalCharacteristics, 8, item => item.label + ': ' + item.value + ' (' + item.confidence + ')')
      : 'None recorded'),
    '- **Owner / landlord:** ' + (model.ownerOrLandlord.length
      ? listText(model.ownerOrLandlord, limits.ownerNames, item => compactDisplayText(item, limits.partyName))
      : 'Not recorded'),
    '- **Other parties:** ' + (model.otherParties.length
      ? listText(model.otherParties, limits.otherParties, item => [compactDisplayText(item.name, limits.partyName), compactDisplayText(item.role, limits.partyRole), item.postalAddress ? compactDisplayText(item.postalAddress, limits.partyAddress) : null].filter(Boolean).join(' — '))
      : 'Not recorded'),
    '- **Public contact details and likely responsible parties:** ' + (model.contacts.length
      ? listText(model.contacts, limits.contacts, item => [
          item.name && item.name !== item.value ? compactDisplayText(item.name, 120) : null,
          item.type + ': ' + compactDisplayText(item.value, limits.contactValue),
          compactDisplayText(item.role, limits.contactRole),
          item.confidence ? 'link confidence: ' + item.confidence : null,
          item.note ? compactDisplayText(item.note, 180) : null,
          item.sourceUrl ? 'source: ' + item.sourceUrl : null
        ].filter(Boolean).join(' — '))
      : 'Not recorded'),
    '- **Price / rate:** ' + (model.price ? compactDisplayText(model.price, 80) : 'Not recorded'),
    '- **Rental history:** ' + (model.rentalHistory.length
      ? listText(model.rentalHistory, limits.rentalHistory, item => compactDisplayText(item, limits.rentalHistoryText))
      : 'Not recorded'),
    '- **Current marketing status:** ' + compactDisplayText(model.marketingStatus, limits.status),
    '- **Research review status:** ' + compactDisplayText(model.reviewStatus, limits.status),
    '- **Last checked:** ' + (model.lastChecked || 'Not recorded'),
    '- **Description:** ' + (model.description ? compactDisplayText(model.description, limits.description) : 'Not recorded'),
    '- **Sources:** ' + (model.sources.length
      ? listText(model.sources, limits.sources, item => '[' + compactDisplayText(item.title.replace(/[\[\]]/g, ''), limits.sourceTitle) + '](' + item.url + ')')
      : 'Not recorded')
  ];
  return lines.join('\n');
}

export function renderPropertyCardsMarkdown(cards: PropertyCardInput[]): string {
  return '# ImmoGR property cards\n\n' +
    'Compact user-facing export. Full evidence, contacts, provenance and extraction metadata remain in the canonical registry.\n\n' +
    cards.map(card => renderPropertyCardMarkdown(toPropertyDisplayModel(card))).join('\n\n---\n\n') + '\n';
}


function htmlEscape(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character] as string);
}
function htmlLink(url: string, label: string): string {
  const safe = /^(https?:|mailto:|tel:)/i.test(url) ? url : '';
  return safe ? '<a href="' + htmlEscape(safe) + '"' + (/^https?:/i.test(safe) ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + htmlEscape(label) + '</a>' : htmlEscape(label);
}
function htmlContact(contact: DisplayContact): string {
  const value = compactDisplayText(contact.value, PROPERTY_CARD_DISPLAY_LIMITS.contactValue);
  if (contact.type === 'email') return htmlLink('mailto:' + contact.value, value);
  if (contact.type === 'phone') return htmlLink('tel:' + contact.value.replace(/[^+\d]/g, ''), value);
  if (contact.type === 'website' && /^https?:\/\//i.test(contact.value)) return htmlLink(contact.value, value);
  return htmlEscape(value);
}

const FILTER_PANEL_CSS = '.filters{background:#fff;border:1px solid #d9e0e7;border-radius:10px;padding:10px 12px;margin-bottom:12px}' +
  '.filters summary{cursor:pointer;font-weight:700}.filters .row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.filters label{display:flex;flex-direction:column}' +
  '.filters input[type=number],.filters select,.filters button{font:inherit;min-height:36px;padding:4px 8px}.filters input[type=number]{width:130px}' +
  '.filters .localities label{flex-direction:row;gap:4px}.periods{display:flex;gap:6px;max-width:760px;margin:-12px 0 12px}' +
  '.periods button{flex:1 1 0;min-width:0;height:30px;padding:0 4px;border:1px solid #14283e;border-radius:6px;background:#fff;color:#14283e;font:700 13px system-ui,sans-serif;white-space:nowrap;cursor:pointer}' +
  '.periods button[aria-pressed=true]{background:#14283e;color:#eef4ff}[hidden]{display:none!important}';

// Shown by the script, so a viewer without scripts sees the full list and no dead controls.
function filterPanelHtml(groups: Array<{ id: string; name: string; cards: unknown[] }>): string {
  const range = (name: string, label: string) => ['min', 'max'].map(side =>
    '<label>' + label + (side === 'min' ? ' from' : ' to') + '<input type="number" min="0" step="any" inputmode="decimal" name="' + side + '-' + name + '"></label>').join('');
  const periods = '<div class="periods" id="periods" role="group" aria-label="Period" hidden>' + [['', 'All'], ['31', 'Month'], ['7', 'Week'], ['1', '24 hours']]
    .map(([days, label]) => '<button type="button" data-days="' + days + '">' + label + '</button>').join('') + '</div>';
  return periods + '<details class="filters" id="filters" hidden><summary>Filters <span id="filter-count"></span></summary><form id="filter-form">' +
    '<div class="row">' + range('rooms', 'Rooms') + '</div><div class="row">' + range('price', 'CHF') + '</div><div class="row">' + range('area', 'm²') + '</div>' +
    '<div class="row"><label>Show cards added<select name="added"><option value="">All</option><option value="365">In the last year</option>' +
    '<option value="31">In the last month</option><option value="7">In the last week</option><option value="1">In the last 24 hours</option></select></label></div>' +
    '<details class="row localities"><summary>Localities</summary><div class="row">' + groups.filter(group => group.cards.length).map(group =>
      '<label><input type="checkbox" name="locality" value="locality-' + htmlEscape(group.id) + '">' + htmlEscape(group.name) + '</label>').join('') + '</div></details>' +
    '<div class="row"><button type="submit">Apply filters</button><button type="reset">Reset filters</button></div></form></details>';
}

// Same rules as filterPropertyCards: a card without the filtered value is hidden.
const FILTER_PANEL_SCRIPT = `(function(){
var panel=document.getElementById('filters'),form=document.getElementById('filter-form'),count=document.getElementById('filter-count');
var cards=Array.prototype.slice.call(document.querySelectorAll('article.card')),sections=Array.prototype.slice.call(document.querySelectorAll('section.locality'));
var links=Array.prototype.slice.call(document.querySelectorAll('.toc-list a')),periods=document.getElementById('periods'),buttons=Array.prototype.slice.call(periods.querySelectorAll('button'));
buttons.forEach(function(button){button.addEventListener('click',function(){form.elements.added.value=button.getAttribute('data-days');apply();});});
function number(name){var value=form.elements[name].value.trim();return value===''?null:Number(value);}
function apply(){
 var ranges=['rooms','price','area'].map(function(name){return {name:name,min:number('min-'+name),max:number('max-'+name)};});
 var days=number('added'),since=days===null?null:Date.now()-days*86400000;
 var places=Array.prototype.slice.call(form.querySelectorAll('input[name=locality]:checked')).map(function(box){return box.value;});
 var shown=0;
 cards.forEach(function(card){
  var keep=(!places.length||places.indexOf(card.parentNode.id)>=0)&&(since===null||Number(card.getAttribute('data-added')||0)>=since)&&ranges.every(function(range){
   if(range.min===null&&range.max===null)return true;
   var value=card.getAttribute('data-'+range.name);
   return value!==null&&(range.min===null||Number(value)>=range.min)&&(range.max===null||Number(value)<=range.max);
  });
  card.hidden=!keep;if(keep)shown++;
 });
 sections.forEach(function(section){section.hidden=!section.querySelector('article.card:not([hidden])');});
 links.forEach(function(link){
  var id=link.getAttribute('href').slice(1),section=id==='property-cards'?null:document.getElementById(id);
  var n=section?section.querySelectorAll('article.card:not([hidden])').length:shown;
  link.textContent=link.textContent.replace(/\\d+$/,'')+n;link.hidden=!!section&&!n;
 });
 buttons.forEach(function(button){button.setAttribute('aria-pressed',String(button.getAttribute('data-days')===form.elements.added.value));});
 count.textContent='· '+shown+' of '+cards.length+' cards';
}
form.addEventListener('submit',function(event){event.preventDefault();apply();});
form.addEventListener('reset',function(){setTimeout(apply,0);});
panel.hidden=false;periods.hidden=false;apply();
})();`;

/** Render one uniform compact HTML catalogue from the canonical property cards. */
export function renderPropertyCardsHtml(
  cards: PropertyCardInput[],
  localities: Array<{ id: string; name: string }>
): string {
  const sortedLocalities = [...localities].sort((a, b) => a.name.localeCompare(b.name, 'de-CH'));
  const grouped = new Map<string, PropertyCardInput[]>();
  for (const locality of sortedLocalities) grouped.set(locality.id, []);
  const localityIdByName = new Map(sortedLocalities.map(item => [item.name, item.id]));
  for (const card of cards) {
    const id = localityIdByName.get(card.locality) || String((card as any).localityId || 'other');
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id)!.push(card);
  }
  const groups = sortedLocalities.map(locality => ({
    ...locality, cards: (grouped.get(locality.id) || []).sort(byFoundDate)
  }));
  for (const [id, items] of grouped) {
    if (!sortedLocalities.some(item => item.id === id)) groups.push({
      id, name: id, cards: items.sort(byFoundDate)
    });
  }
  const toc = '<a href="#property-cards">All-' + cards.length + '</a>' + groups.map(group =>
    '<a href="#locality-' + htmlEscape(group.id) + '">' + htmlEscape(group.name) + '-' + group.cards.length + '</a>').join('');
  const renderCard = (card: PropertyCardInput): string => {
    const model = toPropertyDisplayModel(card);
    const mapUrl = model.mapUrl || ('https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent([model.address, model.locality].filter(Boolean).join(', ') || model.title));
    const missing = (value: string) => '<span class="missing-value">' + htmlEscape(value) + '</span>';
    const contacts = model.contacts.length ? model.contacts.map(item => {
      const label = item.type === 'party'
        ? '<strong>' + htmlEscape(item.name || item.value) + '</strong>'
        : (item.name ? '<strong>' + htmlEscape(item.name) + ':</strong> ' : '') + htmlContact(item);
      const role = item.role !== 'unspecified' ? ' — ' + htmlEscape(item.role) : '';
      const confidence = item.confidence ? ' · Association confidence: ' + htmlEscape(item.confidence) : '';
      const review = item.reviewStatus === 'requires_confirmation' ? ' · confirmation required' : '';
      const note = item.note ? '<div style="font-size:12px;color:#4d5660;margin-top:2px">' + htmlEscape(compactDisplayText(item.note, 420)) + '</div>' : '';
      const source = item.sourceUrl ? '<div style="font-size:12px;margin-top:2px">' + htmlLink(item.sourceUrl, item.sourceTitle || 'Source') + '</div>' : '';
      return '<div style="margin:5px 0;padding-left:8px;border-left:2px solid #e4e8ec"><div>' + label + role + confidence + review + '</div>' + note + source + '</div>';
    }).join('') : missing('Not specified');
    const provisional = model.provisionalCharacteristics.length
      ? '<div class="provisional" data-testid="immogr-provisional-characteristics"><strong>Provisional characteristics — confirmation required:</strong><ul>' +
        model.provisionalCharacteristics.map(item => '<li><strong>' + htmlEscape(item.label) + ':</strong> ' + htmlEscape(item.value) +
          ' · confidence: ' + htmlEscape(item.confidence) + (item.sourceUrl ? ' · ' + htmlLink(item.sourceUrl, 'Source') : '') +
          (item.note ? '<br><small>' + htmlEscape(item.note) + '</small>' : '') + '</li>').join('') + '</ul></div>' : '';
    const title = '';
    const characteristicText = compactPropertyCharacteristics(model);
    const characteristics = '<p><strong>Type and characteristics:</strong> ' + (characteristicText ? htmlEscape(characteristicText) : missing('Not specified')) + '</p>';
    const propertyPage = model.propertyUrl
      ? '<p><strong>Property page:</strong> ' + htmlLink(model.propertyUrl, model.propertyUrlTitle || 'Open property page') + '</p>'
      : '<p><strong>Property page:</strong> ' + missing('Direct link not found') + '</p>';
    const parties = [
      model.ownerOrLandlord.length ? '<p><strong>Owner / landlord:</strong> ' + htmlEscape(model.ownerOrLandlord.join('; ')) + '</p>' : '',
      model.ownerPostalAddresses.length ? '<p><strong>Owner postal address:</strong> ' + htmlEscape(model.ownerPostalAddresses.map(item => item.name + ': ' + item.address).join('; ')) + '</p>' : '',
      model.otherParties.length ? '<p><strong>Other people and organisations:</strong> ' + htmlEscape(model.otherParties.map(item => [item.name, item.role, item.postalAddress].filter(Boolean).join(' — ')).join('; ')) + '</p>' : ''
    ].join('');
    const rental = model.rentalHistory.length ? '<p><strong>Rental history:</strong> ' + htmlEscape(model.rentalHistory.join('; ')) + '</p>' : '';
    const sources = model.sources.length ? '<div class="extra-block"><strong>Sources:</strong><ul>' +
      model.sources.map(source => '<li>' + htmlLink(source.url, source.title) + '</li>').join('') + '</ul></div>' : '';
    const supportingDocuments = card.supportingDocuments?.length ? '<div class="extra-block"><strong>Documents:</strong><ul>' + card.supportingDocuments.map(document => '<li>' + htmlLink(document.url, compactDisplayText(document.title, PROPERTY_CARD_DISPLAY_LIMITS.sourceTitle)) + '</li>').join('') + '</ul></div>' : '';
    const flags = card.reviewFlags?.length ? '<p><strong>Review flags:</strong> ' + htmlEscape(card.reviewFlags.join('; ')) + '</p>' : '';
    const aliases = card.aliases?.length ? '<p><strong>Other property names:</strong> ' + htmlEscape(card.aliases.join('; ')) + '</p>' : '';
    const contactProvenance = card.contacts?.length ? '<div class="extra-block"><strong>Contact roles and provenance:</strong><ul>' +
      card.contacts.map(item => {
        const sources = [...(item.sources || []), ...(item.source ? [item.source] : [])];
        return '<li>' + htmlEscape([item.type, item.value, item.role, item.directness].filter(Boolean).join(' — ')) +
          (sources.length ? ' · ' + sources.map(source => source.url ? htmlLink(source.url, source.title || 'Source') : '').filter(Boolean).join(', ') : '') + '</li>';
      }).join('') + '</ul></div>' : '';
    const backupDetails = ['backupCharacteristics', 'backupOtherParties', 'backupRentalHistory', 'buildingContext', 'contactPostalAddress',
      'originalUnitType', 'priceTextRaw', 'registryStatus', 'reviewStatusRaw', 'updatedAt', 'recoverySources', 'officialGwr', 'fieldEvidence', 'extraction']
      .filter(key => { const value = (card as any)[key]; return value != null && value !== '' && !(Array.isArray(value) && value.length === 0) && !(typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0); })
      .map(key => '<p><strong>' + htmlEscape(key) + ':</strong> ' + htmlEscape(JSON.stringify((card as any)[key])) + '</p>').join('');
    const evidence = card.evidence?.length ? '<div class="extra-block"><strong>Evidence excerpts:</strong><ul>' +
      card.evidence.map(item => '<li>' + (item.url ? htmlLink(item.url, item.title || item.entry || 'Source') : htmlEscape(item.title || 'Source')) +
      (item.page != null ? ' · p. ' + htmlEscape(item.page) : '') +
      (quoteText(item.quote) ? '<blockquote>' + htmlEscape(quoteText(item.quote)) + '</blockquote>' : '') + '</li>').join('') + '</ul></div>' : '';
    // The values the app's own filters read, so the exported page filters exactly like the app.
    const data = ([['rooms', filterNumber(card.rooms)], ['price', monthlyRent(card)],
      ['area', filterNumber(card.areaSqm)], ['added', cardAddedAt(card)]] as Array<[string, number | null]>)
      .map(([name, value]) => value == null ? '' : ' data-' + name + '="' + value + '"').join('');
    return '<article class="card" id="property-' + htmlEscape(card.id) + '"' + data + ' data-search="' +
      htmlEscape([model.title, model.locality, model.address, model.description, ...model.contacts.map(item => item.value)].join(' ').toLocaleLowerCase('de-CH')) + '">' +
      title +
      '<p><strong>Address:</strong> ' + (model.address ? htmlEscape(model.address) : missing('Not specified')) + '</p>' +
      characteristics + propertyPage +
      '<p><strong>Number of rooms:</strong> ' + (model.rooms == null ? missing('Not specified') : htmlEscape(model.rooms) + (model.roomsRequiresConfirmation ? ' (?)' : '')) + '</p>' +
      '<p><strong>Price:</strong> ' + (model.price ? htmlEscape(doubtMark(model.price)) : missing('Not specified')) + '</p>' +
      (foundDateText(card) ? '<p><strong>Found by agent:</strong> ' + foundDateText(card) + '</p>' : '') +
      '<p><strong>Google Maps:</strong> ' + htmlLink(mapUrl, 'Open map') + '</p>' +
      '<div class="contact-section"><strong>Contact information:</strong> ' + contacts + '</div>' +
      '<p><strong>Description:</strong> ' + (model.description ? htmlEscape(model.description) : missing('Description not provided')) + '</p>' +
      '<details><summary>Additional details</summary><div class="extra">' +
      provisional + parties + rental +
      '<p><strong>Status:</strong> ' + htmlEscape(model.marketingStatus) + '</p>' +
      '<p><strong>Review:</strong> ' + htmlEscape(model.reviewStatus) + '</p>' +
      '<p><strong>Last checked:</strong> ' + (model.lastChecked ? htmlEscape(model.lastChecked) : missing('Not specified')) + '</p>' +
      aliases + contactProvenance + flags + sources + supportingDocuments + evidence + backupDetails +
      '</div></details></article>';
  };
  const sections = groups.map(group => '<section class="locality" id="locality-' + htmlEscape(group.id) + '">' +
    '<h2>' + htmlEscape(group.name) + ' <span>(' + group.cards.length + ')</span></h2>' +
    (group.cards.length ? group.cards.map(renderCard).join('') : '<p class="empty">No properties yet.</p>') + '</section>').join('');
  // Stored research notes may be in Russian; the exported page is English.
  return toEnglishNotes('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="description" content="Compact catalogue of canonical ImmoGR properties.">' +
    '<title>ImmoGR — Compact Property Register</title><style>' +
    '*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#f4f6f8;color:#000;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}' +
    'a,a:visited{color:#0000ee;text-decoration:underline;overflow-wrap:anywhere}strong{color:#188038}.missing-value{color:#d93025}a:hover{text-decoration:none}.wrap{max-width:1180px;margin:auto;padding:16px}' +
    '.toc{background:#fff;border:1px solid #d9e0e7;border-radius:10px;padding:12px;margin-bottom:20px}.toc h1{font-size:18px;margin:0 0 10px}' +
    '.toc-list{display:flex;flex-wrap:wrap;align-items:center;column-gap:8px;row-gap:2px}.toc-list a{white-space:nowrap} .toc-list a:not(:last-child)::after{content:\',\';color:#000}' +
    '.locality{scroll-margin-top:12px;margin:0 0 26px}.locality h2{font-size:21px;margin:0 0 10px;padding-bottom:6px;border-bottom:2px solid #d8e0e7}.locality h2 span{font-size:14px;color:#5b6774;font-weight:400}' +
    '.card{max-width:760px;background:#fff;border:1px solid #d9e0e7;border-radius:10px;padding:12px 14px;margin:0 0 12px;overflow-wrap:anywhere;box-shadow:0 1px 3px #0000000b}' +
    '.card h3{font-size:17px;margin:0 0 8px}.card p{margin:5px 0}.card details{margin-top:8px;border-top:1px solid #e4e8ec;padding-top:7px} .card summary{color:#0000ee;cursor:pointer;text-decoration:underline}.card{color:#000}' +
    '.extra{padding-top:8px}.extra-block{margin:8px 0}.extra ul{margin:4px 0;padding-left:20px}.extra li{margin:4px 0}.provisional{margin:7px 0;padding:8px 10px;border-left:3px solid #c58b25;background:#fff8e6;border-radius:4px}.provisional ul{margin:4px 0;padding-left:20px}.provisional li{margin:4px 0}.provisional small{color:#4d5660}blockquote{margin:4px 0;padding-left:9px;border-left:2px solid #d8e0e7;color:#000;font-size:12px}' +
    '.raw pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:520px;overflow:auto;background:#f6f7f8;padding:8px;border-radius:6px;font-size:11px} .empty{color:#000}' +
    FILTER_PANEL_CSS + '@media(max-width:480px){.wrap{padding:10px}}' +
    '</style></head><body><main class="wrap"><nav class="toc" aria-label="Locality index"><h1>Locality index</h1><div class="toc-list">' + toc + '</div></nav>' + filterPanelHtml(groups) + '<div id="property-cards">' +
    sections + '</div></main><script>' + FILTER_PANEL_SCRIPT + '</script></body></html>');
}


export type PropertyCardFilters = {
  addedWithinDays?: number | null;
  needsUpdateOnly?: boolean | null;
  minRooms?: number | null;
  maxRooms?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  minArea?: number | null;
  maxArea?: number | null;
};

/** The number and banner filters that are on, in words, for the line shown above the cards. */
export function describeFilters(filters: PropertyCardFilters): string[] {
  const range = (name: string, min?: number | null, max?: number | null) => {
    const from = min != null && Number.isFinite(min) ? 'from ' + min : '';
    const to = max != null && Number.isFinite(max) ? 'to ' + max : '';
    return from || to ? [name, from, to].filter(Boolean).join(' ') : '';
  };
  return [
    range('rooms', filters.minRooms, filters.maxRooms),
    range('price CHF', filters.minPrice, filters.maxPrice),
    range('area m²', filters.minArea, filters.maxArea),
    filters.needsUpdateOnly ? 'only cards that need updating' : '',
  ].filter(Boolean);
}

const AMOUNT = String.raw`(?:\d{1,3}(?:[’', \u00a0]\d{3})+|\d{4,})(?!\d)`;
const group = (amount: string) => amount.replace(/\D/g, '').replace(/\B(?=(\d{3})+$)/g, "'");

/** Every amount in francs is written one way, CHF 2'350, whatever the source wrote. Dates and areas are left alone. */
export function formatPriceText(text: string | null): string | null {
  if (!text) return text;
  return text
    .replace(new RegExp(String.raw`(CHF\s?(?:[\d’']+\s?[–-]\s?)?)(${AMOUNT})`, 'g'), (_, lead, amount) => lead + group(amount))
    .replace(new RegExp(String.raw`(?<!CHF\s?)(?<![\d.,’'–-])(${AMOUNT}|\d{1,3})\s?CHF(?![\s]?\d)`, 'g'), (_, amount) => 'CHF ' + group(amount));
}

function filterNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const match = value.replace(/[’']/g, '').match(/\d[\d\s.,]*/u);
  if (!match) return null;
  let normalized = match[0].replace(/\s/g, '');
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.lastIndexOf(',') > normalized.lastIndexOf('.')
      ? normalized.replace(/\./g, '').replace(',', '.')
      : normalized.replace(/,/g, '');
  } else if (normalized.includes(',')) {
    const parts = normalized.split(',');
    normalized = parts.length === 2 && parts[1].length !== 3
      ? parts[0] + '.' + parts[1]
      : parts.join('');
  } else if (normalized.includes('.')) {
    const parts = normalized.split('.');
    normalized = parts.length === 2 && parts[1].length === 3 ? parts.join('') : normalized;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/** The monthly rent the price filter compares: a tariff per night or week is not one (D-IMMOGR-088). */
export function monthlyRent(card: PropertyCardInput): number | null {
  const text = String(card.priceText || '');
  const shortStay = /(?:\/|\bper|\bpro)\s*(?:day|night|week|Tag|Nacht|Woche)\b|nightly|weekly|daily|tariff/i.test(text) && !/month|Monat/i.test(text);
  return shortStay ? null : filterNumber(card.askingRentCHF) ?? filterNumber(card.priceText);
}

/** A source quote as shown: the import's own placeholder says nothing to the reader. */
export function quoteText(value: unknown): string {
  return String(value || '').replace(/(?:\s*·\s*)?(?:Historical accommodation|Additional rental) catalogue candidate;[^·]*?(?:review\.|unverified\.)/gi, '')
    .replace(/(?:\s*·\s*)?2015\/16 directory rental candidate[^·]*?(?:review\.|unverified\.)/gi, '').trim().slice(0, 300);
}

/** When the agent found the advertisement (D-IMMOGR-085). A source's own publication date never counts.
 * Older records without the date use the earliest time the agent read the advertisement. */
export function cardAddedAt(card: PropertyCardInput): number | null {
  const known = card as { discoveredAt?: unknown; evidence?: Array<{ retrievedAt?: unknown; identityEligible?: unknown }>; updatedAt?: unknown };
  const found = Date.parse(String(known.discoveredAt || ''));
  if (Number.isFinite(found)) return found;
  const times = (Array.isArray(known.evidence) ? known.evidence.filter(item => item?.identityEligible !== false).map(item => item?.retrievedAt) : [])
    .map(value => Date.parse(String(value || ''))).filter(Number.isFinite);
  const added = times.length ? Math.min(...times) : Date.parse(String(known.updatedAt || ''));
  return Number.isFinite(added) ? added : null;
}

/** Newest find first; the title settles cards found together. */
export function byFoundDate(a: PropertyCardInput, b: PropertyCardInput): number {
  return (cardAddedAt(b) ?? 0) - (cardAddedAt(a) ?? 0) || String(a.title || '').localeCompare(String(b.title || ''), 'de-CH');
}

/** The find date as written on a card, in Swiss time. */
export function foundDateText(card: PropertyCardInput): string {
  const found = cardAddedAt(card);
  return found == null ? '' : new Date(found).toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' });
}

/** When the served registry copy was last read from the private source, if that was more than a day ago. */
export function registryStaleSince(syncedAt: unknown, now = Date.now()): string | null {
  const read = typeof syncedAt === 'string' ? Date.parse(syncedAt) : NaN;
  return Number.isFinite(read) && now - read > 24 * 60 * 60 * 1000 ? new Date(read).toISOString() : null;
}

/** Apply explicit, presentation-only filters without changing or merging canonical property records. */
export function filterPropertyCards<T extends PropertyCardInput>(
  cards: T[],
  filters: PropertyCardFilters
): T[] {
  const has = (value: number | null | undefined): value is number =>
    value != null && Number.isFinite(value);
  const since = has(filters.addedWithinDays) ? Date.now() - filters.addedWithinDays * 86_400_000 : null;
  return cards.filter(card => {
    if (since != null && !((cardAddedAt(card) ?? 0) >= since)) return false;
    if (has(filters.minRooms) || has(filters.maxRooms)) {
      const rooms = filterNumber(card.rooms);
      if (rooms == null || (has(filters.minRooms) && rooms < filters.minRooms) ||
        (has(filters.maxRooms) && rooms > filters.maxRooms)) return false;
    }
    if (has(filters.minPrice) || has(filters.maxPrice)) {
      const price = monthlyRent(card);
      if (price == null || (has(filters.minPrice) && price < filters.minPrice) ||
        (has(filters.maxPrice) && price > filters.maxPrice)) return false;
    }
    if (has(filters.minArea) || has(filters.maxArea)) {
      // areaSqm is dwelling area; areaSqmReported and building area may describe something else.
      const area = filterNumber(card.areaSqm);
      if (area == null || (has(filters.minArea) && area < filters.minArea) ||
        (has(filters.maxArea) && area > filters.maxArea)) return false;
    }
    return true;
  });
}
