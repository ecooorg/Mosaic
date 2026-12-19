// Tells apart a single rental listing from the pages a portal also returns: sale offers, search-result and price-statistics pages.
// Used before a discovery lead is stored, and once over leads that were stored earlier.
const SALE_WORDS = /(?:\b(?:kaufen|zu verkaufen|verkauf|for sale|to buy|buy|vendita|in vendita|[àa] vendre|acheter|zum kauf)\b)/i;
const RENT_WORDS = /(?:\b(?:mieten|zu vermieten|vermiet\w*|for rent|to rent|rent|per month|pro monat|par mois|al mese|affitto|[àa] louer|louer)\b)/i;
const CATALOGUE = [
  /^\s*\d+\s+(?:apartments?|properties|property|houses?|wohnung(?:en)?|h\u00e4user|immobilien|inserate|angebote|annunci|biens)\b/i,
  /\b\d+\s+(?:immobilien|inserate|properties|listings|angebote|annunci|biens)\b/i,
  /\bcompare\s+\d+\s+listings\b/i,
  /\b(?:immobilienpreise|prix immobiliers|prezzi immobiliari|price per square|prix au m[e\u00e8]tre|property prices)\b/i,
  /\b(?:wohnungen|h\u00e4user|immobilien)\s+(?:zum\s+)?(?:mieten|kaufen)\s*:/i,
  /\b(?:apartment|property|properties|house|wohnung|haus)\s+(?:to rent|for rent|for sale)\s+(?:canton|kanton)\b/i,
];
function chfAmount(title) {
  const match = /CHF\s*([\d\u2019',.]+)/i.exec(title);
  return match ? Number(match[1].replace(/[\u2019',.]/g, '')) : null;
}
/** Returns "sale_offer", "catalogue_page" or "" (looks like one rental listing). */
export function nonRentalReason(title, description = '', url = '') {
  const head = String(title || '');
  const text = head + ' ' + String(description || '').slice(0, 160);
  if (CATALOGUE.some((pattern) => pattern.test(head))) return 'catalogue_page';
  const amount = chfAmount(head);
  const perMonth = /per month|pro monat|par mois|al mese|\/\s*mt|monatlich/i.test(head);
  if (amount && amount >= 100000 && !perMonth) return 'sale_offer';
  if (SALE_WORDS.test(head) && !RENT_WORDS.test(head)) return 'sale_offer';
  if (/\/(?:buy|kaufen|acheter|comprare|verkauf)(?:\/|$)/i.test(String(url)) && !RENT_WORDS.test(text)) return 'sale_offer';
  return '';
}

const parseJson = (text, fallback) => { try { return JSON.parse(text || ''); } catch { return fallback; } };
/** One stored discovery lead as a property card, with the same fields the saved registry cards show. */
export function leadRowToCard(row) {

    const evidence=parseJson(row.evidence_json,{}),extracted=parseJson(row.extracted_json,{});
    const fallbackEvidence={sourceId:"immogr-auto-discovery",url:row.canonical_url,title:row.title,quote:row.description,retrievedAt:row.discovered_at,confidence:"unverified"};
    return {
      ...extracted,
      propertyId:row.id,id:row.id,displayName:row.title,title:row.title,
      localityId:row.locality_id,locality:extracted.locality||row.locality_id,
      address:extracted.address||"",unitType:extracted.unitType||"residential_candidate",
      description:extracted.description||row.description,url:row.canonical_url,
      host:row.source_host,sourceId:row.source_provider,excerpt:row.description,
      supportingDocuments:Array.isArray(extracted.supportingDocuments)?extracted.supportingDocuments:[],
      contacts:Array.isArray(extracted.contacts)?extracted.contacts:[],
      roles:Array.isArray(extracted.roles)?extracted.roles:[],
      aliases:Array.isArray(extracted.aliases)?extracted.aliases:[],
      rentalEpisodes:Array.isArray(extracted.rentalEpisodes)?extracted.rentalEpisodes:[],
      evidence:[...(Array.isArray(extracted.evidence)?extracted.evidence:[]),fallbackEvidence],
      reviewStatus:extracted.reviewStatus||"requires_confirmation",
      marketingStatus:extracted.marketingStatus||"discovery_lead",
      sourceStatus:row.source_status,verificationStatus:row.verification_status,
      publishedAt:row.published_at,discoveredAt:row.discovered_at,lastSeenAt:row.last_seen_at,
      sourceProvider:row.source_provider,discoveryEvidence:evidence,
      // Keep every persisted column and both parsed JSON payloads available in the card and HTML export.
      discoveryRecord:{...row,extracted,evidence}
    };
}
