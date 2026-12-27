// Fills what a registry card lacks from the Federal Register of Buildings and Dwellings (D-IMMOGR-079). The register
// describes buildings and flats, never offers: it has no rent and no owner. A flat's value is written only when one
// flat at the address fits the card; otherwise the card just says what the building holds. Pure.
type Card = Record<string, any>;
export type RegisterUnit = Record<string, any>;

const SOURCE = 'https://www.housing-stat.ch/de/data/supply/public.html';
const flat = (value: unknown) => String(value || '').toLowerCase().replace(/ß/g, 'ss').replace(/str\.(?=\s|\d|,|$)/g, 'strasse').replace(/\b(?:sankt|st\.)\s*/g, 'st').replace(/\bpl\./g, 'platz')
  .replace(/fanzerwag/g, 'fenzerwag').replace(/fänzerwäg/g, 'fenzerwäg')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');

/** Locality, street and house number of an address; null when it names no house. */
function houseOf(localityId: unknown, address: unknown) {
  const text = String(address || '');
  const match = /^\s*([^\d,]{3,60}?)\s+(\d{1,4}\s?[a-z]?)\s*(?:,|$)/i.exec(text);
  return match ? { key: String(localityId) + '|' + flat(match[1]) + '|' + flat(match[2]), postcode: /\b(7\d{3})\b/.exec(text)?.[1] || '' } : null;
}

export function registerIndex(units: RegisterUnit[]) {
  const houses = new Map<string, RegisterUnit[]>();
  for (const unit of units) {
    const address = unit.address || {};
    if (unit.recordType !== 'gwr_dwelling' || (unit.dwelling?.dwellingStatus && unit.dwelling.dwellingStatus !== '3004') || !address.street || !address.houseNumber) continue;
    const key = unit.localityId + '|' + flat(address.street) + '|' + flat(address.houseNumber);
    houses.set(key, [...(houses.get(key) || []), unit]);
  }
  return houses;
}

const range = (values: number[], unit: string) => {
  const known = values.filter((value) => value > 0);
  if (!known.length) return null;
  const low = Math.min(...known), high = Math.max(...known);
  return (low === high ? String(low) : low + '–' + high) + ' ' + (unit === 'rooms' && low === 1 && high === 1 ? 'room' : unit);
};
const floorOf = (code: unknown) => {
  const floor = Number(code) - 3100;
  return floor === 0 ? 'ground floor' : floor > 0 && floor < 60 ? 'floor ' + floor : null;
};

/** The card with the register's values added to empty fields, or the same card when the register adds nothing. */
export function fillFromRegister(card: Card, index: ReturnType<typeof registerIndex>): Card {
  const house = houseOf(card.localityId, card.address);
  const all = house ? (index.get(house.key) || []).filter((unit) => !house.postcode || unit.address.postcode === house.postcode) : [];
  if (!all.length) return card;
  const rooms = Number(card.rooms) > 0 ? Number(card.rooms) : null, area = Number(card.areaSqm) > 0 ? Number(card.areaSqm) : null;
  // The register counts whole rooms: an advertised 4.5 is entered there as 4 or 5.
  const fits = all.filter((unit) => (rooms == null || [Math.floor(rooms), Math.ceil(rooms)].includes(Number(unit.dwelling.rooms)))
    && (area == null || Math.abs(Number(unit.dwelling.areaM2) - area) <= Math.max(3, area * 0.05)));
  // Without rooms or area to compare, only a house with a single flat names that flat.
  const unit = fits.length === 1 && (rooms != null || area != null || all.length === 1) ? fits[0] : null;
  const next: Card = { ...card }, evidence: Card = { ...(card.fieldEvidence || {}) };
  const set = (field: string, value: unknown, note: string) => {
    if (value == null || value === '' || (next[field] != null && next[field] !== '')) return;
    next[field] = value;
    evidence[field] = { reviewStatus: 'requires_confirmation', confidence: 'official register', source: { url: SOURCE, title: 'Federal Register of Buildings and Dwellings (BFS)' }, note };
  };
  const years = [...new Set(all.map((item) => Number(String(item.building?.yearOfConstruction || '').slice(0, 4))).filter(Boolean))];
  if (years.length === 1) set('buildingYear', years[0], 'Year of the building at this address.');
  if (unit) {
    const note = 'The only flat at this address that fits the card.';
    set('rooms', Number(unit.dwelling.rooms) || null, note);
    set('areaSqm', Number(unit.dwelling.areaM2) || null, note);
    set('dwellingFloorText', floorOf(unit.dwelling.floorCode), note);
  }
  if (Object.keys(evidence).length) next.fieldEvidence = evidence;
  const shown = fits.length ? fits : all;
  const summary = [shown.length === 1 ? '1 flat' : shown.length + ' flats',
    range(shown.map((item) => Number(item.dwelling.rooms)), 'rooms'), range(shown.map((item) => Number(item.dwelling.areaM2)), 'm²')].filter(Boolean).join(', ');
  next.registerSummary = (fits.length && fits.length < all.length ? 'fitting: ' : 'building: ') + summary;
  return JSON.stringify(next) === JSON.stringify(card) ? card : next;
}

export function fillRegistryFromRegister(rows: Card[], units: RegisterUnit[]) {
  const index = registerIndex(units);
  let changed = 0;
  const filled = rows.map((row) => {
    const next = fillFromRegister(row, index);
    if (next !== row) changed += 1;
    return next;
  });
  return { rows: filled, changed };
}
