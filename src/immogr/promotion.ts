// When a candidate becomes a registry card (D-IMMOGR-063). Used by scripts/immogr-promote-candidates.mjs, which writes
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

/** The registry record a candidate becomes, or null when it does not yet meet the rule. */
export function promotedRecord(card: Card): Card | null {
  const removed = card.listingType === 'inactive';
  const url = card.manualCapture?.url || card.url;
  // What the advertisement itself is, leaving aside that it has been withdrawn.
  const kind = listingType({ title: card.title, description: card.description, url: card.url });
  if (card.sourceStatus === 'owner_removed' || ['sale', 'not_listing', 'not_housing'].includes(removed ? kind : card.listingType) || !url || isListPage(url)) return null;
  const locality = localityOf(card), rooms = Number(card.rooms) > 0 ? Number(card.rooms) : null;
  if (!locality) return null;
  const price = Number(card.askingRentCHF) > 0 || /\d{3}/.test(String(card.priceText || ''));
  // A running advertisement needs its page read, with rooms and rent unless it is a holiday let; the house number
  // may be missing. A withdrawn one is kept as history only when its house and rooms are known.
  if (removed ? !streetOf(card.address) || !rooms : !card.manualCapture || (!HOLIDAY.test(url) && (!rooms || !price))) return null;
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

/** One run over all candidates. Rows are only added to or filled in, never changed in what they already say. */
export function promoteCandidates(candidates: Card[], registry: Card[], ownerRemoved: Card[] = []) {
  const rows = registry.map((row) => ({ ...row }));
  const index = registryIndex(rows), gone = registryIndex(ownerRemoved);
  const byId = new Map(rows.map((row) => [String(row.propertyId), row]));
  let added = 0, filled = 0, held = 0;
  // Running advertisements first, so a withdrawn twin does not take the place of a running one.
  for (const card of [...candidates].sort((a, b) => Number(a.listingType === 'inactive') - Number(b.listingType === 'inactive'))) {
    if (matchRegistry(card, gone).same) continue;
    const record = promotedRecord(card);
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
    } else if (record) {
      if (match.possible) { held += 1; continue; }
      rows.push(record);
      byId.set(record.propertyId, record);
      index.add(record);
      added += 1;
    }
  }
  return { rows, added, filled, held };
}
