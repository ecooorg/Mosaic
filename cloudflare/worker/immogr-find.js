// Looks for what a card misses in sources other than its own listing (D-IMMOGR-075). Pure functions: the query to
// send, and what of the answers may be trusted to describe the same object. A wrong phone number is worse than an
// empty field, so a page counts only when it names the same street and house number, or the same full name, in the
// same place.
import { fieldsFromPage, isListPage } from './immogr-fields.js';

// Directories of people and companies, registers and social sites: they would attach a neighbour's telephone.
const NOT_A_SOURCE = /(?:^|\.)(?:search\.ch|local\.ch|tel\.search\.ch|moneyhouse\.ch|opendi\.ch|swissyp\.com|expydoc\.com|facebook\.com|instagram\.com|linkedin\.com|youtube\.com|tiktok\.com|x\.com|google\.[a-z.]+|admin\.ch|wikipedia\.org|yelp\.com)$/i;
// Words that many flats share: a name made of these only identifies nothing.
const COMMON = /^(?:zimmer|zi|wohnung|ferienwohnung|ferienhaus|apartment|appartment|appartement|studio|chalet|haus|house|flat|mieten|miete|zu|vermieten|rent|for|in|im|am|an|der|die|das|the|and|und|mit|with|per|monat|month|chf|schöne|helle|neue|moderne|residential|property|listing|candidate|superior|deluxe|standard|\d+(?:[.,]5)?)$/;

const flat = (value) => String(value || '').toLowerCase().replace(/ß/g, 'ss').replace(/str\.(?=\s|\d|,|$)/g, 'strasse')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const nameOf = (card) => String(card.displayName || card.title || '').replace(/^\s*\d{1,2}(?:[.,]5)?\s*(?:Zimmer|rooms?)\s*[—–-]\s*/i, '').replace(/\s+/g, ' ').trim();
const noPrice = (card) => card.askingRentCHF == null && (!card.priceText || /^not (?:recorded|specified)$/i.test(String(card.priceText).trim()));

export function missingFields(card) {
  return [card.rooms == null && 'rooms', noPrice(card) && 'price', !String(card.address || '').trim() && 'address',
    !(card.contacts || []).length && 'contacts'].filter(Boolean);
}

/** What the object can be recognised by: its street with house number, else its own name. Null: nothing to search. */
export function identityOf(card, town) {
  const address = String(card.address || '');
  const street = /^\s*([^\d,]{3,45}?)\s+(\d{1,3}\s?[a-zA-Z]?)\s*(?:,|$)/.exec(address);
  const post = /\b(7\d{3})\b/.exec(address)?.[1] || '';
  const place = [post, flat(town)].filter(Boolean);
  if (!place.length) return null;
  if (street && !/auf anfrage/i.test(street[1])) return { kind: 'address', key: flat(street[1] + ' ' + street[2]), place, label: street[1].trim() + ' ' + street[2].trim(), town };
  const name = nameOf(card).split(/\s*[,|]\s*/)[0];
  // A postcode and a town are not a name: every listing of the town carries them.
  const own = flat(name).split(' ').filter((word) => word && !COMMON.test(word) && !flat(town).split(' ').includes(word));
  if (name.length > 70 || !own.some((word) => word.length >= 4) || flat(name).length < 8) return null;
  return { kind: 'name', key: flat(name), place, label: name, town };
}

export function searchQuery(identity) {
  return identity.kind === 'address'
    ? identity.label + ', ' + (identity.place[0] || '') + ' ' + identity.town + ' Wohnung Vermietung Kontakt'
    : '"' + identity.label + '" ' + identity.town + ' Ferienwohnung Adresse Kontakt Preis';
}

const names = (text, identity) => new RegExp('(?:^| )' + identity.key + '(?![a-z0-9])').test(text)
  // "Tgesa La Roiva 2" is not named by "Tgesa La Roiva 23".
  && identity.place.some((word) => text.includes(word));

function describes(source, identity) {
  const head = flat(source.title), start = flat(String(source.title) + ' ' + String(source.snippet).slice(0, 1500));
  if (identity.kind === 'address') return names(start, identity);
  return new RegExp('(?:^| )' + identity.key + '(?![a-z0-9]| \\d)').test(head) && identity.place.some((word) => start.includes(word));
}

/** The fields and contacts that the found pages add to the card, with the pages they came from. */
export function readFound(card, identity, sources) {
  const fields = {}, contacts = new Map(), used = [];
  const want = missingFields(card);
  for (const source of sources || []) {
    let host;
    try { host = new URL(source.url).hostname.replace(/^www\./, ''); } catch { continue; }
    if (NOT_A_SOURCE.test(host) || isListPage(source.url) || !describes(source, identity)) continue;
    const read = fieldsFromPage({ url: source.url, title: source.title, text: source.snippet });
    if (read.removed || read.sale) continue;
    const got = read.fields;
    // Another flat of the same house shares the landlord, not the rooms, the rent or the size.
    const sameRooms = card.rooms != null && got.rooms === card.rooms;
    const sameObject = identity.kind === 'name' ? card.rooms == null || got.rooms == null || sameRooms : sameRooms;
    let added = false;
    const set = (key, value) => { if (value != null && value !== '' && fields[key] == null) { fields[key] = value; added = true; } };
    if (sameObject && want.includes('rooms') && got.rooms <= 9) set('rooms', got.rooms);
    if (sameObject && want.includes('price') && got.askingRentCHF != null) {
      set('askingRentCHF', got.askingRentCHF);
      set('askingRentPeriod', got.askingRentPeriod);
    }
    if (sameObject && card.areaSqm == null) set('areaSqm', got.areaSqm);
    // Only the street, house number, postcode and town: pages run other words into an address.
    const postal = /([A-ZÄÖÜ][\wäöüéèà.-]*(?:[ -][\wäöüéèà.-]+){0,2}?\s\d{1,3}\s?[a-zA-Z]?),\s*(7\d{3}\s+[A-ZÄÖÜ][\wäöüéèà./-]*(?: [A-ZÄÖÜ][\wäöüéèà.-]*)?)/.exec(got.address || '');
    if (identity.kind === 'name' && want.includes('address') && postal) set('address', postal[1].replace(/^(?:Contact|Adresse|Address)\s+/i, '') + ', ' + postal[2]);
    // A business or office at the same address is not the landlord: by address, only a page that offers a home counts.
    if (want.includes('contacts') && (identity.kind === 'name' || got.rooms != null || got.askingRentCHF != null)) {
      for (const contact of got.contacts || []) {
        const id = contact.type + ':' + String(contact.value).toLowerCase().replace(/[\s./()-]/g, '');
        if (contacts.has(id) || contacts.size >= 5) continue;
        contacts.set(id, { ...contact, role: identity.kind === 'address' ? 'found for this address' : 'found for this name', directness: 'from another source, to be confirmed', source: { url: source.url, title: 'Found on ' + host } });
        added = true;
      }
    }
    if (added) used.push(source.url);
  }
  return { found: true, fields: { ...fields, ...(contacts.size ? { contacts: [...contacts.values()] } : {}) }, sources: used.slice(0, 5) };
}
