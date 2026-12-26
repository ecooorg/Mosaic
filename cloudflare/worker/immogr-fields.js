// What a listing's own text says: rooms, rent, area, address, contacts, and what kind of page it is.
// Pure functions, used for stored discovery leads, for pages the Owner saves by hand, and for grouping duplicates.

const number = (text) => Number(String(text).replace(/[\u2019' ]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
const unique = (items, key) => [...new Map(items.map((item) => [key(item), item])).values()];

function roomsIn(text) {
  const half = String(text).replace(/(\d)\s?(?:\u00bd|1\/2)/g, '$1.5').replace(/\*\*/g, '');
  const found = /(\d{1,2}(?:[.,]5)?)[\s-]*(?:Zimmer|Zi\b|Zim\.|rooms?\b|pi\u00e8ces|locali|locale)/i.exec(half)
    || /(?<![A-Za-z\u00c4\u00d6\u00dc\u00e4\u00f6\u00fc])(?:No\. of rooms|Number of rooms|Anzahl Zimmer|Zimmer|Rooms|R\u00e4ume)[\s:|]*(\d{1,2}(?:[.,]5)?)(?![\d.,])/i.exec(half);
  const rooms = found ? number(found[1]) : null;
  return rooms >= 1 && rooms <= 15 ? rooms : null;
}

// A monthly rent, not a sale price, a deposit or a price per square metre.
function rentIn(title, body) {
  const amount = "(\\d{1,2}[\\u2019',]\\d{3}|\\d{3,5})";
  const patterns = [
    [title, new RegExp('CHF\\s*' + amount + '(?![\\d\\u2019\',])', 'i')],
    [title, new RegExp(amount + '\\s*CHF\\b', 'i')],
    [body, new RegExp('(?:Miete|Mietpreis|Bruttomiete|Mietzins|Rent|Loyer|Affitto)\\b[^\\d\\n]{0,25}CHF\\s*' + amount + '(?![\\d\\u2019\',])', 'i')],
    [body, new RegExp('CHF\\s*' + amount + "(?:\\.[-\\u2013])?\\s*(?:\\*\\*)?\\s*(?:/|per |pro |par |al )\\s*(?:month|monat|mois|mese|mt\\b)", 'i')],
    [body, new RegExp('(?:Miete|Mietzins|Rent)\\s*CHF\\s*\\/\\s*(?:Monat|month)\\s*' + amount + '(?![\\d\\u2019\',])', 'i')],
    // The price line a portal puts above the text ("CHF 1,890.–"), and a "Price: 2200 CHF" field.
    [String(body || '').slice(0, 60), new RegExp('^\\W{0,5}CHF\\s*' + amount + '\\.[-\\u2013]', 'i')],
    [body, new RegExp('\\bPrice:\\s*' + amount + '\\s*CHF\\b', 'i')],
  ];
  for (const [text, pattern] of patterns) {
    const found = pattern.exec(String(text || ''));
    const value = found ? number(found[1].replace(/[,']/g, '')) : null;
    if (value >= 200 && value <= 20000) return value;
  }
  return null;
}

function areaIn(text) {
  const clean = String(text).replace(/\*\*/g, '');
  const found = /(?:Surface living|Living\s?space|Living area|Wohnfl\u00e4che|Nettowohnfl\u00e4che|Surface habitable|Fl\u00e4che)[\s:|]*(\d{2,3})\s*m/i.exec(clean)
    || /(\d{2,3})\s*m(?:\u00b2|2)\s*(?:Living area|Wohnfl\u00e4che|living space)/i.exec(clean)
    || /\bauf\s+(\d{2,3})\s*m(?:\u00b2|2)/i.exec(clean);
  const area = found ? Number(found[1]) : null;
  return area >= 10 && area <= 600 ? area : null;
}

const NOT_A_STREET = /(?:rooms?|zimmer|locali|locale|floor|etage|stock|piano|chf|\bm2\b|referenz|objekt|wohnung|apartment)\b/i;
function addressIn(title) {
  const parts = String(title || '').replace(/(strasse|stra\u00dfe|weg|gasse|platz),\s+(?=\d{1,3}\b)/gi, '$1 ').split(/\s*[,\u00b7|]\s*|\s+[-\u2013]\s+|\s+in\s+(?=[A-Z\u00c4\u00d6\u00dc])/);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    if (!/^(?:[A-Z\u00c4\u00d6\u00dc]|v(?:ia|oa)\s)[^\d:!?]{2,40}\s\d{1,3}\s?[a-z]?$/.test(part) || NOT_A_STREET.test(part)) continue;
    const town = /^\d{4}\s+\S/.test(parts[i + 1] || '') ? ', ' + parts[i + 1].trim() : '';
    return part + town;
  }
  return '';
}

/** Rooms, monthly rent, living area and street address found in a title and the text that follows it. */
export function fieldsFromText(title, body = '') {
  const fields = {};
  const rooms = roomsIn(title) ?? roomsIn(body);
  if (rooms != null) fields.rooms = rooms;
  const rent = rentIn(title, body);
  if (rent != null) { fields.askingRentCHF = rent; fields.askingRentPeriod = 'month'; }
  const area = areaIn(title + '\n' + body);
  if (area != null) fields.areaSqm = area;
  // Failing that, a street with a Graubünden post code in the text itself.
  const address = addressIn(title) || (/([A-Z\u00c4\u00d6\u00dc][\w\u00c0-\u017e.'-]*(?:stra\u00dfe|strasse|weg|gasse|platz)\s\d{1,3}[a-z]?),\s*(7\d{3}\s[A-Z\u00c4\u00d6\u00dc][\w\u00c0-\u017e/-]*)/.exec(body) || []).slice(1).join(', ');
  if (address) fields.address = address;
  return fields;
}

// Pages that describe no single object: the building register, a contact or team page, a directory, a document, a homepage.
const NO_LISTING = /gwr\.admin\.ch|\/(?:kontakt|contact|ueber-uns|about-us|oeffnungszeiten|team)(?:[\/?#.-]|$)|kontaktinformationen|\/\/(?:www\.)?(?:search\.ch\/tel|local\.ch|opendi|swissyp|moneyhouse)|\.opendi\.|\.pdf(?:[?#]|$)|^https?:\/\/[^\/?#]+\/?$/i;
export const isNoListing = (url) => NO_LISTING.test(String(url));

// Addresses of a portal or a tourism office that stand on every one of its pages: they are not the landlord's.
const SITE_EMAIL = /^(?:null|undefined|info@lenzerheide\.swiss|contact@graubuenden\.ch)(?:@|$)/i;
const siteContact = (value) => SITE_EMAIL.test(String(value).trim()) || String(value).replace(/\D/g, '').endsWith('812542424');

// What follows these headings describes other objects, not this one.
const OTHERS = /\n[ \t]*(?:Similar objects|Similar listings|\u00c4hnliche (?:Objekte|Inserate)|Weitere Angebote|Empfehlungen|Objets similaires|Annunci simili)\b/i;
const ownPart = (body) => { const at = body.slice(300).search(OTHERS); return at < 0 ? body : body.slice(0, at + 300); };
// Tab names a tourism page prints above its description.
const tidy = (text) => String(text).replace(/^(?:\s*(?:Prices|Preise|Directions|Wegbeschreibung|Contact|Kontakt|Description|Beschreibung)[ \t]*\n)+/i, '').trim();

const SALE_URL = /\/(?:buy|kaufen|acheter|comprare|acquistare|verkauf)(?:[/?-]|$)/i;
const SALE_TITLE = /\b(?:kaufen|zu verkaufen|verkauf|for sale|to buy|[\u00e0a] vendre|in vendita)\b/i;
const RENT_TEXT = /(?:\/(?:rent|mieten|louer|affittare|flat|wohnung)\/|\bmieten\b|zu vermieten|\bfor rent\b|\bto rent\b|\brental\b|\bmiete\b|per month|\/ ?month|\/ ?monat|pro monat|affitto|louer)/i;
const NOT_HOUSING = /\b(?:parkplatz|einstellplatz|parking|garage|lager\w*|b\u00fcro\w*|gewerbe\w*|office|commercial|werkstatt|praxis|atelier|storage|ladenlokal|retail|hobbyraum|bastelraum)\b/i;
const HOUSING = /(?:wohnung|wohnen|haus\b|h\u00e4usli|apartment|flat\b|house|studio|chalet|maisonette|zimmer|rooms?\b|loft)/i;
const CATALOGUE_URL = /\/(?:matching-list|trefferliste|real-estate\/|ort-)|\/(?:mieten|kaufen)\/?$|\/immobilien\/marktplatz\/|\/ukv\/(?:result|ukv_result_order|search)(?:[\/?#]|$)/i;

/** "rent", "sale", "not_listing", "not_housing", "inactive", "removed" or "unclear". */
export function listingType({ title = '', description = '', url = '', sourceStatus = '' } = {}) {
  const head = String(title);
  // The Owner removed it: kept in storage so the search does not bring it back, shown nowhere.
  if (sourceStatus === 'owner_removed') return 'removed';
  if (sourceStatus === 'listing_inactive') return 'inactive';
  if (sourceStatus === 'catalogue_page' || CATALOGUE_URL.test(url) || /^\s*\d+\s+(?:apartments|wohnungen|properties|immobilien)\b/i.test(head)) return 'not_listing';
  const price = /(?:CHF|Price:)\s*(\d[\d\u2019',]{5,})/i.exec(head + ' ' + String(description).slice(0, 200));
  if (sourceStatus === 'sale_offer' || SALE_URL.test(url) || (SALE_TITLE.test(head) && !RENT_TEXT.test(head)) || (price && number(price[1].replace(/[,']/g, '')) >= 100000)) return 'sale';
  if (NOT_HOUSING.test(head) && !HOUSING.test(head) && roomsIn(head) == null && !(roomsIn(description) >= 2)) return 'not_housing';
  if (RENT_TEXT.test(url + ' ' + head + ' ' + String(description).slice(0, 700)) || rentIn(head, description) != null) return 'rent';
  return 'unclear';
}

// Parsing an address is the costly part of matching saved pages to cards, and the same addresses come back for every
// card. A Worker request has only a few milliseconds of processor time, so each address is read once.
function once(read) {
  const known = new Map();
  return (url) => {
    const address = String(url);
    let value = known.get(address);
    if (value === undefined) {
      if (known.size >= 20000) known.clear();
      known.set(address, value = read(address));
    }
    return value;
  };
}

/** The same advertisement has one key on every address it is published under. */
export const listingKey = once(readListingKey);

function readListingKey(url) {
  let parsed;
  try { parsed = new URL(String(url)); } catch { return ''; }
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const path = parsed.pathname.replace(/\/+$/, '');
  const id = (pattern) => pattern.exec(path)?.[1];
  if (host.endsWith('flatfox.ch') && id(/\/(\d{6,})$/)) return 'flatfox:' + id(/\/(\d{6,})$/);
  if (/^(?:homegate|immoscout24)\.ch$/.test(host) && id(/\/(\d{9,11})$/)) return 'smg:' + id(/\/(\d{9,11})$/);
  if (/^(?:anibis|tutti)\.ch$/.test(host) && id(/\/(\d{8,})$/)) return host + ':' + id(/\/(\d{8,})$/);
  return host + path.toLowerCase() + (parsed.search || '');
}

const PHONE = /(?<![\d.])(?:\+41|0041|0)[\s.]?\(?\d{2}\)?[\s./-]?\d{3}[\s./-]?\d{2}[\s./-]?\d{2}(?![\d])/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}/g;
const PORTAL_MAIL = /@(?:[\w-]+\.)*(?:homegate|immoscout24|flatfox|comparis|anibis|tutti|newhome|womilo|sentry|example)\./i;
const NOT_FOUND_TITLE = /^\s*404\b|seite nicht gefunden|page not found|page introuvable|pagina non trovata/i;
const REMOVED = /(?:nicht mehr verf\u00fcgbar|no longer (?:available|online)|n'est plus disponible|non \u00e8 pi\u00f9 disponibile|inserat wurde (?:gel\u00f6scht|deaktiviert)|this ad (?:has been|was) (?:removed|deleted))/i;

// Said by a portal at the top of a page whose advertisement is gone. Further down the same words may be about a lift.
const GONE_HEAD = /this listing is currently not available|dieses objekt ist (?:leider )?(?:gerade |zurzeit |derzeit )?nicht verf\u00fcgbar|cet (?:objet|bien) n'est (?:malheureusement )?(?:actuellement )?pas disponible|quest'oggetto (?:purtroppo )?(?:al momento )?non \u00e8 (?:al momento )?disponibile|dieses inserat ist (?:zurzeit|derzeit|momentan|aktuell) nicht verf\u00fcgbar|cette annonce (?:n'est actuellement pas|est actuellement in)disponible|quest[oa] (?:annuncio|inserzione) (?:al momento )?non (?:\u00e8|\u00e8 attualmente) disponibile|diese web-adresse f\u00fchrt zu keiner seite|this web ?address (?:does not|doesn't) lead|cette adresse web ne m\u00e8ne|questo indirizzo web non porta/i;
// A page that offers the object for sale: its address, its first lines, or a price named as a purchase price.
const SALE_PAGE = /\/verkaufsobjekt\//i;
const SALE_HEAD = /(?:^|\n)[ \t]*(?:Priority\s+)?(?:Buy an? [\d\u00bd]|Kaufen \u203a)/;
const SALE_PRICE = /(?:Purchase price|Selling price|Kaufpreis)[\s:]*(?:CHF\s*\d{1,3}(?:[\u2019',]\d{3}){1,2}|By request)|CHF\s*\d{1,3}(?:[\u2019',]\d{3}){1,2}(?:\.[\u2013-])?\s*Kaufpreis/i;
const PER_WEEK = /(\d[\d\u2019',]{2,6})(?:\.[\u2013-])?\s*(?:CHF\s*)?(?:pro Woche|per week|par semaine|alla settimana|\/\s?(?:Woche|week))/i;

// Where portals send the reader when the advertisement is gone: a list of other flats, or a "not found" page.
const GONE_URL = /[?&]expired=|matching-list|trefferliste|nicht-gefunden|not-found/i;

function structuredData(jsonLd) {
  const found = {};
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    const set = (key, value) => { if (value && found[key] == null) found[key] = value; };
    set('rooms', Number(node.numberOfRooms?.value ?? node.numberOfRooms) || null);
    set('areaSqm', Number(node.floorSize?.value) || null);
    set('price', Number(node.offers?.price ?? node.offers?.priceSpecification?.price) || null);
    set('phone', typeof node.telephone === 'string' ? node.telephone : null);
    set('email', typeof node.email === 'string' ? node.email : null);
    if (node.address?.streetAddress) set('address', [node.address.streetAddress, [node.address.postalCode, node.address.addressLocality].filter(Boolean).join(' ')].filter(Boolean).join(', '));
    Object.values(node).forEach(visit);
  };
  for (const block of String(jsonLd || '').split('\n\u0000\n')) { try { visit(JSON.parse(block)); } catch { /* a portal's own broken block says nothing */ } }
  return found;
}

/** Everything a page saved by hand says about one property. */
export function fieldsFromPage({ url = '', title = '', text = '', jsonLd = '', links = [] } = {}) {
  const full = String(text).replace(/\r/g, ''), body = ownPart(full);
  // A removed listing's page shows other, recommended listings: nothing on it describes this card.
  if (GONE_HEAD.test(body.slice(0, 700)) || REMOVED.test(body.slice(0, 5000)) || NOT_FOUND_TITLE.test(title) || GONE_URL.test(url)) return { fields: { contacts: [] }, removed: true };
  const head = String(title) || body.trim().split('\n')[0] || '';
  const fields = fieldsFromText(head, body.slice(0, 20000));
  const data = structuredData(jsonLd);
  if (data.rooms >= 1 && data.rooms <= 15) fields.rooms = data.rooms;
  if (data.areaSqm >= 10 && data.areaSqm <= 600) fields.areaSqm = data.areaSqm;
  // A floor is taken only where a line of the page's own part names it as such.
  const floor = /(?:^|\n)[ \t]*(?:Stockwerk|Etage|Floor|Geschoss)[ \t]*:?[ \t]*\n?[ \t]*(Dachgeschoss|Erdgeschoss|Untergeschoss|\d{1,2}\.[ \t]?(?:OG|Obergeschoss|Stock)|(?:Floor )?\d{1,2}(?![\d.]))/i.exec(body.slice(0, 20000));
  if (floor) fields.dwellingFloorText = floor[1].trim();
  // The size of the plot is not the size of the flat.
  if (fields.areaSqm && new RegExp('Grundst\\u00fcck\\w*[\\s:|]*' + fields.areaSqm + '\\s*m', 'i').test(body)) delete fields.areaSqm;
  if (data.price >= 200 && data.price <= 20000) { fields.askingRentCHF = data.price; fields.askingRentPeriod = 'month'; }
  if (data.address) fields.address = data.address;
  if (!fields.address) {
    // Some sites write the town first: "7402 Bonaduz - Sculmserstrasse 14".
    const townFirst = /^\s*(7\d{3} [A-Z\u00c4\u00d6\u00dc][^\n,\d-]{1,30}?) - ([A-Z\u00c4\u00d6\u00dc][^\d\n,]{2,40}\s\d{1,3}\s?[a-z]?)\s*$/m.exec(body);
    if (townFirst) fields.address = townFirst[2].trim() + ', ' + townFirst[1].trim();
  }
  if (!fields.address) {
    const street = /^[ \t]*([A-Z\u00c4\u00d6\u00dc][^\d\n,]{2,40}[ \t]\d{1,3}[ \t]?[a-z]?),?[ \t]*(?:\n[ \t]*)?(?:CH,[ \t]*)?(7\d{3}[ \t]+[A-Z\u00c4\u00d6\u00dc](?:(?![ \t][-\u2013][ \t])[^\n,|]){1,40})/m.exec(body)
      // A street without a house number, when its name says it is one.
      || /^[ \t]*((?:(?:Via|Voa) [^\d\n,]{2,30}|[A-Z\u00c4\u00d6\u00dc][^\d\n,]{2,30}(?:strasse|weg|gasse))),[ \t]*(7\d{3}[ \t]+[A-Z\u00c4\u00d6\u00dc][^\n,|]{1,30})$/m.exec(body);
    if (street) fields.address = street[1].trim() + ', ' + street[2].trim();
  }
  // Portals put blank lines between the paragraphs, so the text ends at what follows it on the page, not at a gap.
  const description = /(?:^|\n)\s*(?:Description|Beschreibung|Descrizione)\s*\n+([\s\S]{40,3000}?)(?=\n\s*(?:Listing ID|Inserate?[- ]?(?:ID|Nr)|Object ref|Objektreferenz|Contact the advertiser|Anbieter kontaktieren)\b|\n\s*\n\s*\n\s*\n|$)/i.exec(body);
  if (description) fields.description = tidy(description[1]);
  // The registry is about Graub\u00fcnden: an address with another post code is the seller's or the portal's.
  if (/\b\d{4,5}\s+[A-Z\u00c4\u00d6\u00dc]/.test(fields.address || '') && !/\b7\d{3}\s/.test(fields.address)) delete fields.address;
  const sale = SALE_URL.test(url) || SALE_PAGE.test(url) || SALE_HEAD.test(body.slice(0, 400)) || SALE_PRICE.test(body.slice(0, 1500));
  const weekly = PER_WEEK.exec(body.slice(0, 1500));
  if (sale) { delete fields.askingRentCHF; delete fields.askingRentPeriod; }
  else if (weekly) {
    const amount = number(weekly[1].replace(/[,']/g, ''));
    if (amount >= 200 && amount <= 20000) { fields.askingRentCHF = amount; fields.askingRentPeriod = 'week'; }
  }
  const linked = (scheme) => links.filter((link) => String(link).startsWith(scheme)).map((link) => decodeURIComponent(String(link).slice(scheme.length).split('?')[0]).trim());
  const phones = unique([data.phone, ...linked('tel:'), ...(body.match(PHONE) || [])].filter((value) => value && !siteContact(value)), (value) => value.replace(/\D/g, '').slice(-9)).slice(0, 5);
  const emails = unique([data.email, ...linked('mailto:'), ...(body.match(EMAIL) || [])].filter((value) => value && !PORTAL_MAIL.test(value) && !siteContact(value)), (value) => value.toLowerCase()).slice(0, 5);
  fields.contacts = [
    ...phones.map((value) => ({ type: 'phone', value: value.trim(), role: 'listing contact route', directness: 'as published on the listing', source: { url, title: 'Saved listing page' } })),
    ...emails.map((value) => ({ type: 'email', value: value.trim(), role: 'listing contact route', directness: 'as published on the listing', source: { url, title: 'Saved listing page' } })),
  ];
  return { fields, removed: false, ...(sale ? { sale: true } : {}) };
}

const EMPTY = (value) => value == null || value === '' || (Array.isArray(value) && value.length === 0);

/**
 * Fills empty card fields from the saved pages, oldest first. A guess made from a search snippet gives way to what a
 * page says, and what one saved page said gives way to a newer one; contacts add up.
 */
export function applyCaptures(card, captures) {
  return [...captures].sort((a, b) => String(a.captured_at).localeCompare(String(b.captured_at))).reduce(applyCapture, card);
}

// Notes an import left where a description belongs; the screen shows them as no description.
const PLACEHOLDER = /historical accommodation catalogue candidate|additional rental catalogue candidate|sie verwenden einen veralteten browser|exact unit identity.*require review/i;

// What was found in other sources fills empty fields only and never counts as the listing page having been saved.
function applyFound(card, saved, capture) {
  if (!saved.sources?.length) return card;
  const next = { ...card, foundSources: unique([...(card.foundSources || []), ...saved.sources], (url) => url), foundAt: capture.captured_at };
  const blankPrice = EMPTY(card.priceText) || /^not (?:recorded|specified)$/i.test(card.priceText);
  for (const [key, value] of Object.entries(saved.fields || {})) {
    if (key === 'contacts') next.contacts = unique([...(card.contacts || []), ...value.filter((item) => !siteContact(item.value))], (item) => item.type + ':' + String(item.value).toLowerCase());
    else if (key === 'askingRentCHF') {
      if (!EMPTY(card.askingRentCHF) || !blankPrice) continue;
      next.askingRentCHF = value;
      next.askingRentPeriod = saved.fields.askingRentPeriod;
      next.priceText = 'CHF ' + String(value).replace(/\B(?=(\d{3})+(?!\d))/g, "'") + ' / ' + (saved.fields.askingRentPeriod || 'month') + ' (found on another source, requires confirmation)';
    } else if (key !== 'askingRentPeriod' && EMPTY(card[key])) next[key] = value;
  }
  return next;
}

function applyCapture(card, capture) {
  let saved;
  try { saved = JSON.parse(capture.fields_json); } catch { return card; }
  if (saved.found) return applyFound(card, saved, capture);
  // Saved from the register or a contact page: nothing on it describes the object.
  if (isNoListing(capture.url)) return card;
  // A saved list fills nothing by guess: the card gets its own link and price only if the list names it.
  if (saved.list) {
    const entry = listEntryFor(card, saved.list);
    const listed = { ...card, listParsedAt: capture.captured_at };
    if (!entry) return listed;
    listed.listedUrl = entry.url;
    if (entry.fields.priceText && (EMPTY(card.priceText) || /^not (?:recorded|specified)$/i.test(card.priceText))) listed.priceText = entry.fields.priceText;
    return listed;
  }
  const next = { ...card, manualCapture: { capturedAt: capture.captured_at, url: capture.url } };
  if (saved.removed || GONE_URL.test(String(capture.url))) return { ...next, listingType: 'inactive' };
  if (saved.sale) next.listingType = 'sale';
  const guessed = new Set(card.derivedFields || []);
  for (let [key, value] of Object.entries(saved.fields || {})) {
    if (key === 'description') value = tidy(value);
    if (key === 'address' && String(value).includes('\n')) continue;
    if (key === 'contacts') next.contacts = unique([...(card.contacts || []), ...value.filter((item) => !siteContact(item.value))], (item) => item.type + ':' + String(item.value).toLowerCase());
    else if (!EMPTY(value) && (EMPTY(card[key]) || guessed.has(key) || (key === 'description' && PLACEHOLDER.test(String(card[key]))))) { next[key] = value; guessed.add(key); }
  }
  next.derivedFields = [...guessed];
  return next;
}

// A page that describes many objects. It is split into its entries instead of filling one card.
const LIST_PAGE = /matching-list|trefferliste|marktplatz|\/(?:mieten|kaufen|louer|affittare|rent|buy)(?:[/?]|$)|\/(?:city|ort)-|\/(?:ferienwohnung|holiday-rentals|location-vacances|appartamenti-vacanza)\/[^/?#]+\/?(?:[?#]|$)|mieten-gemeinde|\/ukv\/?$|\/ukv\/search(?:[/?#]|$)/i;
export const isListPage = once((url) => !/\d{5,}|[0-9a-f]{32}|apartmentUid|[?&]id=/i.test(String(url)) && LIST_PAGE.test(String(url)));

const GENERIC_NAME = /^(?:ferienwohnung|ferienhaus|wohnung|apartment|studio|chalet|haus)$/;
const plain = (value) => String(value || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');

/** The single objects of a saved list page, from the links the helper found and the text around each. */
export function listEntries(listUrl, items = []) {
  let list;
  try { list = new URL(listUrl); } catch { return []; }
  const host = (url) => url.hostname.replace(/^www\./, '');
  const base = list.pathname.replace(/\/+$/, '') + '/';
  const found = new Map();
  for (const item of items) {
    let url;
    try { url = new URL(String(item.url)); } catch { continue; }
    if (host(url) !== host(list)) continue;
    if (!(url.pathname.startsWith(base) && url.pathname.length > base.length + 1) && !/\d{6,}\/?$|[0-9a-f]{32}\/?$/i.test(url.pathname)) continue;
    url.hash = '';
    const text = String(item.text || '').slice(0, 300);
    const name = String(item.name || '').trim().slice(0, 120) || text.trim().split('\n')[0].slice(0, 120);
    if (!name || isListPage(url.href) || found.has(url.href)) continue;
    const fields = fieldsFromText(name, text);
    const price = /CHF\s*(\d[\d\u2019',]*)/i.exec(text);
    if (price && /woche|week|semaine|settimana/i.test(text)) {
      delete fields.askingRentCHF;
      delete fields.askingRentPeriod;
      fields.priceText = 'from CHF ' + price[1].replace(/[,\u2019]/g, "'") + ' per week (holiday rental)';
    }
    found.set(url.href, { url: url.href, name, fields });
  }
  return [...found.values()].slice(0, 200);
}

/** The entry of a list that is this card: the same name, once, and not a word every flat is called by. */
export function listEntryFor(card, entries) {
  const names = [card.displayName, card.title, ...(card.aliases || [])].map(plain).filter((name) => name.length > 2 && !GENERIC_NAME.test(name));
  const matches = entries.filter((entry) => names.includes(plain(entry.name)));
  return matches.length === 1 ? matches[0] : null;
}

// The saved pages sorted by what finds them, built once for one list of captures.
const indexes = new WeakMap();
function captureIndex(captures) {
  let index = indexes.get(captures);
  if (!index) {
    index = { card: new Map(), key: new Map(), list: new Map() };
    const add = (map, key, item) => { if (!key) return; const found = map.get(key); if (found) found.push(item); else map.set(key, [item]); };
    for (const item of captures) {
      add(index.card, item.card_id, item);
      add(index.key, item.listing_key, item);
      if (isListPage(item.url)) add(index.list, item.listing_key, item);
    }
    indexes.set(captures, index);
  }
  return index;
}

/** The saved pages of a card, found by the card itself or by the advertisement's number. */
export function capturesFor(card, captures) {
  // A numbered advertisement is recognised by its number. An address shared by many cards (an archive document) is not.
  const key = listingKey(card.url).includes(':') ? listingKey(card.url) : '';
  const links = new Set([card.url, ...(card.evidence || []).map((item) => item?.url)].filter((url) => url && isListPage(url)).map(listingKey));
  const index = captureIndex(captures);
  const found = new Set([...(index.card.get(card.id) || []), ...(index.key.get(key) || []), ...[...links].flatMap((link) => index.list.get(link) || [])]);
  return [...found];
}

const FILLABLE = ['rooms', 'askingRentCHF', 'askingRentPeriod', 'areaSqm', 'address', 'priceText', 'description'];
const richness = (card) => (card.sourceStatus === 'page_accessible' ? 100 : 0) + FILLABLE.filter((key) => !EMPTY(card[key])).length;
const RANK = ['removed', 'inactive', 'sale', 'not_listing', 'not_housing', 'rent', 'unclear'];

/**
 * One card per advertisement. Records that share a listing number are one card that keeps every link; a matching
 * address and rent only marks a possible duplicate. Nothing is removed from storage.
 */
export function groupCandidateCards(cards, captures = []) {
  const groups = new Map();
  for (const card of cards) {
    const key = listingKey(card.url) || card.id;
    groups.set(key, [...(groups.get(key) || []), card]);
  }
  const merged = [...groups.values()].map((members) => {
    const [first, ...rest] = [...members].sort((a, b) => richness(b) - richness(a));
    const card = { ...first };
    for (const other of rest) for (const key of FILLABLE) if (EMPTY(card[key]) && !EMPTY(other[key])) card[key] = other[key];
    card.listingType = RANK.find((type) => members.some((item) => item.listingType === type)) || 'unclear';
    card.records = members.map((item) => ({ id: item.id, url: item.url, title: item.title }));
    const index = captureIndex(captures);
    const found = new Set([...members.flatMap((member) => index.card.get(member.id) || []), ...(index.key.get(listingKey(first.url)) || [])]);
    return applyCaptures(card, [...found]);
  });
  const place = (card) => (card.address && card.askingRentCHF ? [card.localityId, String(card.address).split(',')[0].toLowerCase().replace(/str\./, 'strasse').replace(/\s+/g, ''), card.askingRentCHF].join('|') : '');
  const places = new Map();
  for (const card of merged) if (place(card)) places.set(place(card), [...(places.get(place(card)) || []), card]);
  for (const same of places.values()) {
    if (same.length < 2) continue;
    for (const card of same) card.possibleDuplicates = same.filter((other) => other !== card).map((other) => ({ id: other.id, url: other.url, title: other.title }));
  }
  return merged;
}
