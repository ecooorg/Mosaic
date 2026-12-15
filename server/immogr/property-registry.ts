import type { SourceCard } from './source-first.ts';

export type RentalEpisodeCandidate = {
  sourceId: string;
  sourceUrl: string;
  observedAt: string;
  rentalFormat: 'tourist' | 'seasonal' | 'long_term' | 'unknown';
  periodLabel: string | null;
  priceAmount: number | null;
  currency: string | null;
  pricePeriod: string | null;
  evidenceQuote: string;
};

export type PropertyIdentityCandidate = {
  propertyKey: string;
  displayName: string;
  locality: string;
  identityConfidence: 'title_locality_match' | 'source_url_match';
  sourceUrls: string[];
  rentalEpisodes: RentalEpisodeCandidate[];
};

function normalize(value: string, stripLocality = false): string {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').toLocaleLowerCase('de-CH')
    .replace(/\b(?:ferienwohnung|ferienhaus|ferienunterkunft|unterkunft|chalet|maien[sä]ss|apartment|appartement|holiday home|holiday apartment|vacation rental)\b/gi, ' ')
    .replace(stripLocality ? /\b(?:tschiertschen|praden)\b/gi : /$^/, ' ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

export function buildPropertyKey(title: string, locality: string): string {
  const identity = normalize(title, true) + '|' + normalize(locality);
  return identity.split('|').map(value => value || 'unknown').join('|');
}

export function inferRentalEpisode(card: Pick<SourceCard, 'sourceId'|'url'|'fetchedAt'|'excerpt'|'priceAmount'|'currency'|'pricePeriod'>): RentalEpisodeCandidate {
  const text = card.excerpt || '';
  const rentalFormat = /ferien|holiday|vacation|tourist|gäste|guest|kurzzeit|short.?term|weekend|nacht/i.test(text) ? 'tourist'
    : /saison|winterseason|sommerseason|winter|sommer|seasonal/i.test(text) ? 'seasonal'
    : /langzeit|long.?term|dauervermiet|jährlich|yearly/i.test(text) ? 'long_term' : 'unknown';
  const yearRange = text.match(/\b((?:19|20)\d{2})\s*[-–/]\s*(?:(?:19|20)\d{2}|\d{2})\b/);
  const year = text.match(/\b(?:19|20)\d{2}\b/);
  const periodLabel = yearRange ? yearRange[0] : year ? year[0] : /winter|sommer|season|saison/i.test(text) ? (text.match(/(?:winter|sommer|season|saison)[^.,;]{0,35}/i)?.[0] || null) : null;
  return {
    sourceId: card.sourceId,
    sourceUrl: card.url,
    observedAt: card.fetchedAt,
    rentalFormat,
    periodLabel,
    priceAmount: card.priceAmount,
    currency: card.currency,
    pricePeriod: card.pricePeriod,
    evidenceQuote: text.slice(0, 500),
  };
}

export function buildPropertyIdentityCandidates(cards: readonly SourceCard[]): PropertyIdentityCandidate[] {
  const byKey = new Map<string, PropertyIdentityCandidate>();
  for (const card of cards) {
    if (!card.locality || !card.title || !card.url) continue;
    const propertyKey = buildPropertyKey(card.title, card.locality);
    if (normalize(card.title).length < 3) continue;
    const existing = byKey.get(propertyKey);
    const episode = inferRentalEpisode(card);
    if (!existing) {
      byKey.set(propertyKey, {
        propertyKey,
        displayName: card.title,
        locality: card.locality,
        identityConfidence: 'title_locality_match',
        sourceUrls: [...new Set(card.sourceUrls?.length ? card.sourceUrls : [card.url])],
        rentalEpisodes: [episode],
      });
      continue;
    }
    existing.sourceUrls = [...new Set([...existing.sourceUrls, ...(card.sourceUrls?.length ? card.sourceUrls : [card.url])])];
    const episodeIdentity = episode.sourceUrl.replace(/#.*$/, '');
    if (!existing.rentalEpisodes.some(item => item.sourceUrl.replace(/#.*$/, '') === episodeIdentity && item.sourceId === episode.sourceId)) existing.rentalEpisodes.push(episode);
    if (card.title.length > existing.displayName.length) existing.displayName = card.title;
  }
  return [...byKey.values()];
}
