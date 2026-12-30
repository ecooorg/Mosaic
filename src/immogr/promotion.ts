// When a candidate becomes a registry card (D-IMMOGR-063, D-IMMOGR-093). Used by scripts/immogr-promote-candidates.mjs, which writes
// the registry, and by the screen, which then no longer lists the candidate.
import { isListPage, listingKey, listingType } from '../../cloudflare/worker/immogr-fields.js';
import { IMMOGR_LOCALITIES } from './localities';

type Card = Record<string, any>;

/** Holiday lets have no monthly rent: their owners are possible landlords (D-IMMOGR-078). */
const HOLIDAY = /chalet\.myswitzerland\.com|shop\.churtourismus\.ch|shop\.flimslaax\.com|graubuenden\.ch\/[a-z]{2}\/(?:lodging|beherbergung)\//i;

const EMPTY = (value: unknown) => value == null || value === '';
const flat = (value: unknown) => String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
const places = new Map(IMMOGR_LOCALITIES.map((place) => [flat(place.name), place.id]));

/** Street with house number, in one spelling. Empty when the address names no house. */
const streetOf = (address: unknown) => {
  const street = String(address || '').split(',')[0].replace(/\b7\d{3}\b.*$/, '').replace(/str(?:\.|asse)/i, 'str');
  if (!/[a-zäöü]{3}.*\s\d+\s?[a-z]?\b/i.test(street) || /^(?:schöne|helle|moderne|grosse|neue)\s+\d/i.test(street.trim())) return '';
  // "Bonaduz Dorfstrasse 15" is Dorfstrasse 15.
  const [first, ...rest] = street.trim().split(/\s+/);
  return flat(places.has(flat(first)) && rest.length > 1 ? rest.join(' ') : street);
};

/** The place the address is in: its own town when it names one, else the place the candidate was found for. */
function localityOf(card: Card): string {
  const address = String(card.address || '');
  const town = /\b(\d{4})\s+([^,(]+)/.exec(address);
  if (!town) return String(card.localityId || '');
  if (!town[1].startsWith('7')) return '';
  // "Flims Dorf" and "Laax GR" name Flims and Laax; "Trin Mulin" is a place of its own.
  const words = town[2].trim().split(/\s+/);
  for (let count = words.length; count; count -= 1) {
    const id = places.get(flat(words.slice(0, count).join(' ')));
    if (id) return id;
  }
  return '';
}

const addressKey = (card: Card) => (streetOf(card.address) ? localityOf(card) + '|' + streetOf(card.address) + '|' + Number(card.rooms) : '');
/** One postcode serves neighbouring villages, so "7430 Rongellen" and "7430 Thusis" may be one and the same house. */
const postcodeKey = (card: Card) => {
  const code = /\b(7\d{3})\b/.exec(String(card.address || ''))?.[1];
  return code && streetOf(card.address) ? code + '|' + streetOf(card.address) + '|' + Number(card.rooms) : '';
};
const urlsOf = (card: Card): string[] => [...new Set([card.url, ...(card.records || []).map((item: Card) => item.url), ...(card.evidence || []).map((item: Card) => item?.url)]
  .filter((url): url is string => Boolean(url) && !isListPage(url)))];
const ownUrls = (card: Card): string[] => [...new Set([card.url, ...(card.records || []).map((item: Card) => item.url)].filter((url) => url && !isListPage(url)) as string[])];

export function registryIndex(rows: Card[]) {
  const ids = new Set<string>(), links = new Map<string, Set<string>>(), addresses = new Map<string, Card[]>(), merged = new Map<string, string>();
  const add = (row: Card) => {
    const id = String(row.propertyId || row.id);
    ids.add(id);
    for (const key of row.mergedListings || []) merged.set(String(key), id);
    for (const url of urlsOf(row)) links.set(listingKey(url), (links.get(listingKey(url)) || new Set()).add(id));
    for (const key of [addressKey(row), postcodeKey(row)]) if (key) addresses.set(key, [...(addresses.get(key) || []), row]);
  };
  rows.forEach(add);
  return { ids, links, addresses, merged, add };
}

/** `same`: the card of this very advertisement. `possible`: one that looks like the same flat; the Owner decides. */
export function matchRegistry(card: Card, index: ReturnType<typeof registryIndex>): { same?: string; possible?: boolean } {
  if (index.ids.has(String(card.id))) return { same: String(card.id) };
  // An advertisement the Owner joined to a card (D-IMMOGR-069) stays that card, whatever else shares its link.
  const joined = ownUrls(card).map((url) => index.merged.get(listingKey(url))).find(Boolean);
  if (joined) return { same: joined };
  // Only a link that names one advertisement counts: an agency or catalogue page is shared by many flats.
  const numbered = ownUrls(card).map((url) => listingKey(url)).filter((key) => key.includes(':') || /\d{5,}|[a-f0-9]{8}-[a-f0-9]{4}/.test(key));
  const linked = new Set(numbered.flatMap((key) => [...(index.links.get(key) || [])]));
  if (linked.size === 1) return { same: [...linked][0] };
  const alike = [addressKey(card), postcodeKey(card)].flatMap((key) => index.addresses.get(key) || [])
    .some((row) => EMPTY(row.areaSqm) || EMPTY(card.areaSqm) || Number(row.areaSqm) === Number(card.areaSqm));
  return { possible: linked.size > 1 || alike };
}

/** Flatfox publishes its listings through its own interface: one confirmed there needs no saved page (D-IMMOGR-093). */
export function isApiConfirmed(card: Card): boolean {
  return card.sourceStatus === 'page_accessible' && !['owner-list', 'manual'].includes(card.sourceProvider)
    && listingKey(card.url).startsWith('flatfox:');
}

/** The registry record a candidate becomes, or null when it does not meet the rule. */
export function promotedRecord(card: Card): Card | null {
  const removed = card.listingType === 'inactive';
  const url = card.manualCapture?.url || card.url;
  // What the advertisement itself is, leaving aside that it has been withdrawn.
  const kind = listingType({ title: card.title, description: card.description, url: card.url });
  if (card.sourceStatus === 'owner_removed' || ['sale', 'not_listing', 'not_housing'].includes(removed ? kind : card.listingType) || !url || isListPage(url)) return null;
  const locality = localityOf(card), rooms = Number(card.rooms) > 0 ? Number(card.rooms) : null;
  if (!locality) return null;
  const price = Number(card.askingRentCHF) > 0 || /\d{3}/.test(String(card.priceText || ''));
  if (removed) {
    // A withdrawn advertisement is kept as history while it still leads somewhere: a house, or rooms with a rent.
    if (!streetOf(card.address) && !(rooms && price)) return null;
  } else if (card.manualCapture) {
    // A read rental moves with what it says; missing values stay empty (D-IMMOGR-093).
    if (card.listingType !== 'rent' && !rooms && !price && !HOLIDAY.test(url)) return null;
  } else if (!(isApiConfirmed(card) && rooms && price)) return null;
  return recordOf(card, url, locality, rooms);
}

/** The record itself; also used when the Owner moves a named candidate that misses a value. */
export function recordOf(card: Card, url: string, locality: string, rooms: number | null): Card {
  const removed = card.listingType === 'inactive';
  const links = ownUrls(card);
  const place = card.address || IMMOGR_LOCALITIES.find((item) => item.id === locality)?.name || locality;
  return {
    propertyId: String(card.id), localityId: locality,
    ...(card.discoveredAt ? { discoveredAt: card.discoveredAt } : {}),
    displayName: (rooms ? String(rooms) + ' Zimmer — ' : '') + (rooms || card.address ? String(place) : String(card.title || place).replace(/\s+/g, ' ').trim() + ' — ' + String(place)),
    unitType: /house/.test(String(card.unitType)) ? 'house' : 'apartment',
    address: card.address || null, rooms, areaSqm: card.areaSqm ?? null,
    askingRentCHF: card.askingRentCHF ?? null, askingRentPeriod: card.askingRentPeriod ?? null, priceText: card.priceText ?? null,
    description: String(card.description || '').replace(/\[(?:phone|contact) omitted\]/g, '').slice(0, 1200),
    contacts: card.contacts || [], roles: card.roles || [], aliases: card.title ? [String(card.title)] : [],
    evidence: [url, ...links.filter((other) => other !== url)].map((link) => ({ sourceId: 'immogr-candidate', url: link, title: String(card.title || ''), quote: String(card.address || card.title || ''), retrievedAt: card.manualCapture?.capturedAt || card.lastSeenAt || null })),
    rentalEpisodes: [], reviewStatus: 'requires_confirmation', registryStatus: removed ? 'listing_removed' : 'promoted_candidate',
    ...(removed ? { listingType: 'inactive' } : {}),
    ...(card.manualCapture ? { manualCapture: card.manualCapture } : {}),
  };
}

/** What a session decided about a candidate the rule cannot settle (data/immogr/registry/candidate-decisions.jsonl). */
export type CandidateDecision = { candidateId: string; action: 'new' | 'merge' | 'discard'; into?: string; localityId?: string; reason?: string };

const decisionFor = (card: Card, decisions: Map<string, CandidateDecision>) =>
  [card.id, ...(card.records || []).map((item: Card) => item.id)].map((id) => decisions.get(String(id))).find(Boolean);

/** Why a candidate waits for a session: it needs no loading, and the rule neither moves nor drops it. Empty otherwise. */
export function waitingReason(card: Card, match: ReturnType<typeof matchRegistry>): string {
  if (match.same || card.sourceStatus === 'owner_removed') return '';
  if (promotedRecord(card)) return match.possible ? 'possible duplicate' : '';
  if (!card.manualCapture || ['sale', 'not_listing', 'not_housing', 'inactive', 'removed'].includes(card.listingType)) return '';
  return localityOf(card) ? 'unclear kind without rooms and rent' : 'place outside the list';
}

/** Joins a candidate to the card of the same flat: its links, contacts and whatever the card did not say. */
function join(row: Card, card: Card): boolean {
  const own = ownUrls(card);
  const have = new Set(urlsOf(row).map(listingKey));
  const links = own.filter((url) => !have.has(listingKey(url)));
  const record = recordOf(card, own[0] || '', String(row.localityId), Number(card.rooms) > 0 ? Number(card.rooms) : null);
  row.evidence = [...(row.evidence || []), ...record.evidence.filter((item: Card) => links.includes(item.url))];
  for (const key of ['address', 'rooms', 'areaSqm', 'askingRentCHF', 'askingRentPeriod', 'priceText']) if (EMPTY(row[key]) && !EMPTY(record[key])) row[key] = record[key];
  const known = new Set((row.contacts || []).map((item: Card) => item.type + ':' + flat(item.value)));
  row.contacts = [...(row.contacts || []), ...record.contacts.filter((item: Card) => !known.has(item.type + ':' + flat(item.value)))];
  // Only a link that names one advertisement may claim it: an agency page is shared by many flats.
  const numbered = own.map((url) => listingKey(url)).filter((key) => key.includes(':') || /\d{5,}|[a-f0-9]{8}-[a-f0-9]{4}/.test(key));
  const before = (row.mergedListings || []).length;
  row.mergedListings = [...new Set([...(row.mergedListings || []), ...numbered])];
  return links.length > 0 || row.mergedListings.length > before;
}

export function promoteCandidates(candidates: Card[], registry: Card[], ownerRemoved: Card[] = [], decisions: CandidateDecision[] = []) {
  const decided = new Map(decisions.map((item) => [String(item.candidateId), item]));
  const rows = registry.map((row) => ({ ...row }));
  const index = registryIndex(rows), gone = registryIndex(ownerRemoved);
  const byId = new Map(rows.map((row) => [String(row.propertyId), row]));
  let added = 0, filled = 0, held = 0;
  // Running advertisements first, so a withdrawn twin does not take the place of a running one.
  for (const card of [...candidates].sort((a, b) => Number(a.listingType === 'inactive') - Number(b.listingType === 'inactive'))) {
    const decision = decisionFor(card, decided);
    if (decision?.action === 'discard' || matchRegistry(card, gone).same) continue;
    let record = promotedRecord(card);
    const match = matchRegistry(card, index);
    if (match.same) {
      const row = byId.get(match.same)!;
      // The card made from this candidate is dated by the day the advertisement was first found.
      if (row.propertyId === String(card.id) && card.discoveredAt && (!row.discoveredAt || String(card.discoveredAt) < String(row.discoveredAt))) { row.discoveredAt = card.discoveredAt; filled += 1; }
      const have = new Set(urlsOf(row).map(listingKey));
      const links = ownUrls(card).filter((url) => !have.has(listingKey(url)));
      if (!record || !links.length) continue;
      row.evidence = [...(row.evidence || []), ...record.evidence.filter((item: Card) => links.includes(item.url))];
      for (const key of ['address', 'rooms', 'areaSqm', 'askingRentCHF', 'askingRentPeriod', 'priceText']) if (EMPTY(row[key]) && !EMPTY(record[key])) row[key] = record[key];
      if (!row.contacts?.length) row.contacts = record.contacts;
      index.add(row);
      filled += 1;
    } else if (decision?.action === 'merge') {
      const row = byId.get(String(decision.into));
      if (row && join(row, card)) { index.add(row); filled += 1; }
    } else if (record || decision?.action === 'new') {
      if (match.possible && decision?.action !== 'new') { held += 1; continue; }
      if (!record) {
        const url = card.manualCapture?.url || card.url, locality = decision?.localityId || localityOf(card) || String(card.localityId || '');
        if (!url || !locality) continue;
        record = recordOf(card, url, locality, Number(card.rooms) > 0 ? Number(card.rooms) : null);
      }
      rows.push(record);
      byId.set(record.propertyId, record);
      index.add(record);
      added += 1;
    }
  }
  return { rows, added, filled, held };
}
