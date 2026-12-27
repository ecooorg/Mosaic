// Fills empty rooms, area and rent of registry cards from the list pages already saved in the locality archives
// (D-IMMOGR-092). A value is taken only from an entry with exactly this street and house number that does not
// contradict what the card already says, and only when all such entries agree. Pure.
type Card = Record<string, any>;
export type ArchiveDocument = { localityId?: unknown; url?: unknown; publisher?: unknown; retrievedAt?: unknown; extractedText?: unknown };
export type ArchiveEntry = { rooms: number; areaSqm: number | null; rentCHF: number; url: string; publisher: string; savedOn: string };

const flat = (value: unknown) => String(value || '').toLowerCase().replace(/ß/g, 'ss').replace(/str\.(?=\s|\d|,|$)/g, 'strasse')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');

/** “Street 12” and the postcode of an address; null when it names no house. */
function houseOf(address: unknown) {
  const text = String(address || '');
  const match = /^\s*([^\d,]{3,60}?\s+\d{1,4}\s?[a-z]?)\s*(?:,|$)/i.exec(text);
  return match ? { street: flat(match[1]), postcode: /\b(7\d{3})\b/.exec(text)?.[1] || '' } : null;
}

// One offer on a rental list page: “2.5 Zimmer • 50 m² • Wohnung / address / highlights / CHF 1'200”.
const ENTRY = /(\d{1,2}(?:\.5)?) Zimmer(?: • (\d{2,4}) m²)? • [^\n]{3,40}\n\s*([^\n]{3,80}, 7\d{3} [^\n]{2,40})\n((?:(?! Zimmer)[\s\S]){0,400}?)CHF\s(\d{1,2}(?:['’]\d{3})|\d{3})(?![\d'’])/g;

export function archiveIndex(documents: ArchiveDocument[]) {
  const houses = new Map<string, ArchiveEntry[]>();
  for (const doc of documents) {
    const text = String(doc.extractedText || '').replace(/&#x27;/g, "'").replace(/\u00a0/g, ' ');
    for (const match of text.matchAll(ENTRY)) {
      const house = houseOf(match[3]);
      const rent = Number(match[5].replace(/['’]/g, ''));
      // Weekly and nightly holiday prices are not a monthly rent.
      if (!house || rent < 300 || rent > 20000 || /woche|nacht|week|night/i.test(match[4])) continue;
      const key = String(doc.localityId) + '|' + house.postcode + '|' + house.street;
      houses.set(key, [...(houses.get(key) || []), { rooms: Number(match[1]), areaSqm: Number(match[2]) || null, rentCHF: rent,
        url: String(doc.url || ''), publisher: String(doc.publisher || ''), savedOn: String(doc.retrievedAt || '').slice(0, 10) }]);
    }
  }
  return houses;
}

const only = <T,>(values: (T | null)[]): T | null => {
  const known = [...new Set(values.filter((value): value is T => value != null))];
  return known.length === 1 ? known[0] : null;
};
const blank = (value: unknown) => value == null || value === '' || /^not (?:recorded|specified)$/i.test(String(value));

export function fillFromArchive(card: Card, index: ReturnType<typeof archiveIndex>, shared = false): Card {
  const house = houseOf(card.address);
  if (!house?.postcode || card.listingType === 'sale') return card;
  const rooms = Number(card.rooms) > 0 ? Number(card.rooms) : null, area = Number(card.areaSqm) > 0 ? Number(card.areaSqm) : null;
  const all = index.get(String(card.localityId) + '|' + house.postcode + '|' + house.street) || [];
  const sameArea = (entry: ArchiveEntry) => area != null && entry.areaSqm != null && Math.abs(entry.areaSqm - area) <= Math.max(2, area * 0.03);
  // Where several cards could be the offered flat, only its area says which one it is.
  const fits = all.filter((entry) => (rooms == null || entry.rooms === rooms)
    && (area == null || entry.areaSqm == null || sameArea(entry)) && (!shared || sameArea(entry)));
  if (!fits.length) return card;
  const next: Card = { ...card }, evidence: Card = { ...(card.fieldEvidence || {}) };
  const newest = [...fits].sort((a, b) => b.savedOn.localeCompare(a.savedOn))[0];
  const proof = { reviewStatus: 'requires_confirmation', confidence: 'saved list page', source: { url: newest.url, title: newest.publisher },
    note: 'From a list page saved ' + newest.savedOn + '; same street and house number.' };
  let changed = false;
  const set = (field: string, value: unknown) => {
    if (value == null || !blank(next[field])) return;
    next[field] = value; evidence[field] = proof; changed = true;
  };
  // Without rooms or area on the card, the offers must at least agree on the number of rooms.
  if (rooms == null && area == null && only(fits.map((entry) => entry.rooms)) == null) return card;
  set('rooms', only(fits.map((entry) => entry.rooms)));
  set('areaSqm', only(fits.map((entry) => entry.areaSqm)));
  const rent = only(fits.map((entry) => entry.rentCHF));
  if (rent != null && blank(card.priceText) && blank(card.askingRentCHF)) {
    next.askingRentCHF = rent;
    next.askingRentPeriod = 'month';
    next.priceText = 'CHF ' + String(rent).replace(/\B(?=(\d{3})+(?!\d))/g, "'") + ' / month (requires confirmation)';
    evidence.askingRentCHF = proof; changed = true;
  }
  if (!changed) return card;
  next.fieldEvidence = evidence;
  return next;
}

/** `held` lists cards with a field the Owner or a check has cleared on purpose; those are left alone. */
export function fillRegistryFromArchive(rows: Card[], documents: ArchiveDocument[], held: Set<string> = new Set()) {
  const index = archiveIndex(documents);
  const place = (row: Card) => { const house = houseOf(row.address); return house ? String(row.localityId) + '|' + house.street : ''; };
  const shared = (row: Card) => Boolean(place(row)) && rows.some((other) => other !== row && place(other) === place(row)
    && (!(Number(row.rooms) > 0) || !(Number(other.rooms) > 0) || Number(other.rooms) === Number(row.rooms)));
  let changed = 0;
  const filled = rows.map((row) => {
    const next = held.has(String(row.propertyId)) ? row : fillFromArchive(row, index, shared(row));
    if (next !== row) changed += 1;
    return next;
  });
  return { rows: filled, changed };
}
