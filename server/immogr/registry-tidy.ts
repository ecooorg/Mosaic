// Keeps registry cards free of contacts that cannot reach the flat, of repeats and of page debris, and applies the
// Owner-approved per-card corrections on every rebuild, so a fix does not come back undone (D-IMMOGR-088). Pure.
type Card = Record<string, any>;
export type Correction = {
  propertyId: string;
  reason: string;
  set?: Card;
  removeContacts?: string[];
  dropAliases?: string[];
  mergeInto?: string;
};

export const contactKey = (type: unknown, value: unknown) => {
  const text = String(value || '').trim();
  return String(type || '') === 'phone' ? text.replace(/\D/g, '').replace(/^(?:00)?41(?:0(?=\d{9}))?/, '0') : text.toLowerCase();
};

const PHONE_BOOK = /(?:search\.ch\/tel|opendi\.ch|local\.ch\/(?:[a-z]{2}\/)?d\/)/i;
const PROPERTY_BUSINESS = /immobil|liegenschaft|verwaltung|treuhand|hauswart|property|real estate/i;

/** A phone-book entry of a resident or a shop at the address: it names nobody who lets the flat. */
function fromPhoneBook(contact: Card): boolean {
  const sources = [...(contact.sources || []), ...(contact.source ? [contact.source] : [])].filter((item) => item?.url);
  return sources.length > 0 && sources.every((item) => PHONE_BOOK.test(item.url) &&
    !PROPERTY_BUSINESS.test([item.url, item.title, contact.contactPerson].join(' ')));
}

/** A page listing many offers: a number standing on it belongs to no particular flat. */
export const isListPage = (url: unknown) =>
  /trefferliste|matching-list|realadvisor\.ch\/[a-z]{2}\/mieten\/(?:gemeinde-[^/]+|\d{4}-[^/]+)\/wohnung\/?$|\/ukv\/?$/i.test(String(url || ''));

const PHRASES: Array<[RegExp, string]> = [
  [/\s*\/\s*\u043c\u0435\u0441\u044f\u0446/g, ' / month'], [/\s*\/\s*\u043d\u0435\u0434\u0435\u043b\u044e/g, ' / week'], [/\s*\/\s*\u0441\u0443\u0442\u043a\u0438/g, ' / day'],
  [/\(\u0446\u0435\u043d\u0430 \u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043d\u0438\u044f\)/g, '(requires confirmation)'],
  [/\(\u043f\u0435\u0440\u0438\u043e\u0434 \u043e\u043f\u043b\u0430\u0442\u044b \u043d\u0435 \u0443\u043a\u0430\u0437\u0430\u043d; \u0446\u0435\u043d\u0430 \u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043d\u0438\u044f\)/g, '(period not stated; requires confirmation)'],
  [/\u0446\u0435\u043d\u0430 \u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043d\u0438\u044f/g, 'requires confirmation'], [/\u043f\u0435\u0440\u0438\u043e\u0434 \u043e\u043f\u043b\u0430\u0442\u044b \u043d\u0435 \u0443\u043a\u0430\u0437\u0430\u043d/g, 'period not stated'],
  [/^\u041f\u0443\u0431\u043b\u0438\u0447\u043d\u044b\u0439 \u043a\u043e\u043d\u0442\u0430\u043a\u0442 \u0443\u043f\u0440\u0430\u0432\u043b\u044f\u044e\u0449\u0435\u0439 \u043a\u043e\u043c\u043f\u0430\u043d\u0438\u0438.*$/s, 'property_manager'],
  [/^\u041f\u0443\u0431\u043b\u0438\u0447\u043d\u044b\u0439 \u043a\u043e\u043d\u0442\u0430\u043a\u0442 \u0430\u0433\u0435\u043d\u0442\u0441\u0442\u0432\u0430\/\u0443\u043f\u0440\u0430\u0432\u043b\u044f\u044e\u0449\u0435\u0439 \u043a\u043e\u043c\u043f\u0430\u043d\u0438\u0438.*$/s, 'property_manager'],
  [/^\u041f\u0443\u0431\u043b\u0438\u0447\u043d\u044b\u0439 \u043a\u043e\u043d\u0442\u0430\u043a\u0442 \u0430\u0433\u0435\u043d\u0442\u0441\u0442\u0432\u0430.*$/s, 'agency'],
  [/^\u0425\u0430\u0440\u0430\u043a\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043a\u0430 \u0437\u0434\u0430\u043d\u0438\u044f \u0438\u0437 GWR.*$/s, 'Building register value; not the flat’s own.'],
  [/^\u041e\u0444\u0438\u0446\u0438\u0430\u043b\u044c\u043d\u0430\u044f \u0440\u0430\u0441\u0448\u0438\u0444\u0440\u043e\u0432\u043a\u0430 \u043a\u043e\u0434\u0430 GWR.*$/s, 'Building register value; refers to the building.'],
  [/^\u041f\u043b\u043e\u0449\u0430\u0434\u044c \u044f\u0432\u043d\u043e \u0443\u043a\u0430\u0437\u0430\u043d\u0430 \u0432 \u0441\u043e\u0445\u0440\u0430\u043d\u0451\u043d\u043d\u043e\u0439 \u043f\u0443\u0431\u043b\u0438\u043a\u0430\u0446\u0438\u0438.*$/s, 'Area stated in the saved advertisement; check that it is this flat.']
];
const english = (value: unknown): unknown => typeof value === 'string'
  ? PHRASES.reduce((text, [pattern, to]) => text.replace(pattern, to), value)
  : Array.isArray(value) ? value.map(english)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, english(item)])) : value;

const DESCRIPTION_LIMIT = 700;
/** The advertisement's own words without page furniture; empty import placeholders become null. */
export function tidyDescription(value: unknown): string | null {
  let text = String(value || '').replace(
    /(?:Historical accommodation catalogue candidate|Additional rental catalogue candidate|2015\/16 directory rental candidate)[\s\S]*?(?:require[sd]? review\.|unverified\.|$)/gi, ' ').trim();
  if (/\*\*|^#|\s#{1,4}(?:\s|$)|\]\(http|Get full property|GoldPartner|Condition: Used|\n- /.test(text)) {
    text = text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/Get full property details[\s\S]*?(?:E-?mail|Email)\b/gi, ' ')
      .replace(/Hol dir alle Details zur Immobilie[\s\S]*?E-?Mail\b/gi, ' ')
      .replace(/(?:###? Travel time|### Wegzeit|#### Quelle)[\s\S]*?(?=\s##? |$)/gi, ' ')
      .replace(/Pricing & Reviews|Availability: In stock\.|Condition: Used\.|GoldPartner|PremiumPartner/gi, ' ')
      .replace(/\*\*|\\(?=[-*])|(?:^|\s)#{1,4}(?=\s|$)/g, ' ');
  }
  text = text.replace(/\s+/g, ' ').trim();
  if (text.length > DESCRIPTION_LIMIT) {
    const cut = text.slice(0, DESCRIPTION_LIMIT);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '));
    text = end > DESCRIPTION_LIMIT / 2 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')) + ' …';
  }
  return text || null;
}

const streetOf = (text: unknown) => /([\p{L}.-]*(?:strasse|straße|weg|wäg|gasse|platz))\s+(\d+\s?[a-z]?)\b/iu.exec(String(text || ''))?.[0]
  .toLowerCase().replace(/ß/g, 'ss').replace(/\s/g, '') || null;

/** The floor the advertisement names, when it names exactly one. */
export function floorFromText(value: unknown): string | null {
  const text = String(value || '');
  if (/maisonette|duplex|\b\d\.\s*(?:und|and|&)\s*\d\./i.test(text)) return null;
  const found = new Set<string>();
  for (const match of text.matchAll(/\b(\d)\.\s?(?:OG\b|Obergeschoss|Stockwerk|Stock\b)|\b(\d)(?:st|nd|rd|th) floor\b/gi)) found.add('floor ' + (match[1] || match[2]));
  if (/\bground floor\b|\bErdgeschoss\b/i.test(text)) found.add('ground floor');
  return found.size === 1 ? [...found][0] : null;
}

export function tidyCard(card: Card): Card {
  const seen = new Map<string, Card>();
  for (const contact of card.contacts || []) {
    if (fromPhoneBook(contact)) continue;
    const key = contact.type + '|' + contactKey(contact.type, contact.value);
    const kept = seen.get(key);
    if (!kept) { seen.set(key, { ...contact }); continue; }
    const sources = [...(kept.sources || (kept.source ? [kept.source] : [])), ...(contact.sources || (contact.source ? [contact.source] : []))];
    if (sources.length) kept.sources = [...new Map(sources.map((item: Card) => [item.url + '|' + item.title, item])).values()];
  }
  for (const contact of seen.values()) {
    const sources = [...(contact.sources || []), ...(contact.source ? [contact.source] : [])].filter((item) => item?.url);
    if (sources.length && sources.every((item) => isListPage(item.url)) && !contact.note) contact.note = 'From a page listing many offers; not confirmed for this flat.';
  }
  const own = streetOf(card.address);
  const next: Card = english({ ...card, contacts: [...seen.values()] }) as Card;
  const floor = next.dwellingFloorText ? null : floorFromText(card.description);
  if (floor) {
    next.dwellingFloorText = floor;
    next.fieldEvidence = { ...(next.fieldEvidence || {}), dwellingFloorText: { reviewStatus: 'requires_confirmation', confidence: 'medium', note: 'Stated in the advertisement text.' } };
  }
  next.description = tidyDescription(next.description);
  if (own) next.aliases = (next.aliases || []).filter((alias: string) => !streetOf(alias) || streetOf(alias) === own);
  return next;
}

function withoutContacts(card: Card, values: string[]): Card[] {
  const gone = new Set(values.flatMap((value) => [contactKey('phone', value), contactKey('email', value)]).filter(Boolean));
  return (card.contacts || []).filter((contact: Card) => !gone.has(contactKey(contact.type, contact.value)));
}

/** Corrections first, then the general rules. Cards merged away are returned apart with where they went. */
export function tidyRegistry(rows: Card[], corrections: Correction[]) {
  const byId = new Map(rows.map((row) => [String(row.propertyId), { ...row }]));
  const merged: Array<{ card: Card; into: string; reason: string }> = [];
  for (const fix of corrections) {
    const card = byId.get(fix.propertyId);
    if (!card) continue;
    if (fix.removeContacts) card.contacts = withoutContacts(card, fix.removeContacts);
    if (fix.dropAliases) card.aliases = (card.aliases || []).filter((alias: string) => !fix.dropAliases!.includes(alias));
    Object.assign(card, fix.set || {});
    const target = fix.mergeInto ? byId.get(fix.mergeInto) : null;
    if (!target || target === card) continue;
    const have = new Set((target.evidence || []).map((item: Card) => item.url + '|' + item.quote));
    target.evidence = [...(target.evidence || []), ...(card.evidence || []).filter((item: Card) => !have.has(item.url + '|' + item.quote))];
    target.contacts = [...(target.contacts || []), ...(card.contacts || [])];
    for (const field of ['rooms', 'areaSqm', 'priceText', 'askingRentCHF', 'description', 'discoveredAt']) {
      if (field === 'discoveredAt' && card[field] && target[field] > card[field]) target[field] = card[field];
      else if ((target[field] == null || target[field] === '' || target[field] === 'Not recorded') && card[field]) target[field] = card[field];
    }
    byId.delete(fix.propertyId);
    merged.push({ card, into: fix.mergeInto!, reason: fix.reason });
  }
  // A removal holds even when the number came back through a merge or a new scan.
  for (const fix of corrections) {
    const card = byId.get(fix.mergeInto || fix.propertyId);
    if (card && fix.removeContacts) card.contacts = withoutContacts(card, fix.removeContacts);
  }
  const out = [...byId.values()].map(tidyCard);
  // What was taken off a card is handed back whole, so that it can be filed and restored.
  const left = new Map(out.map((card) => [String(card.propertyId), new Set((card.contacts || []).map((item: Card) => contactKey(item.type, item.value)))]));
  const into = new Map(merged.map((item) => [String(item.card.propertyId), item.into]));
  const removed = rows.flatMap((row) => {
    const have = left.get(into.get(String(row.propertyId)) || String(row.propertyId));
    const gone = (row.contacts || []).filter((item: Card) => !have?.has(contactKey(item.type, item.value)));
    return gone.length ? [{ propertyId: String(row.propertyId), address: row.address ?? null, contacts: [...new Map<string, Card>(gone.map((item: Card) => [contactKey(item.type, item.value), item])).values()] }] : [];
  });
  return { rows: out, merged, removed };
}
