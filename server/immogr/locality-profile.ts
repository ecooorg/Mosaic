import type { ImmoGRLocality } from './localities.ts';

export type ImmoGRLocalityProfile = {
  localityId: string;
  canonicalName: string;
  canton: string;
  aliases: string[];
  excludedLocalities: string[];
  researchStartYear: number;
  researchEndYear: number;
  boundaryPolicy: 'canonical_locality_only';
  sourcePriority: readonly string[];
};

export type HistoricalDiscoverySeed = {
  label: string;
  url: string;
  sourceId: string;
  format: 'html';
};

const SOURCE_FAMILIES = [
  { id: 'historical_accommodation_directory', label: 'historical accommodation directory', terms: ['Unterkunftsverzeichnis', 'Ferienwohnungsverzeichnis'] },
  { id: 'historical_brochure', label: 'historical accommodation brochure', terms: ['Unterkunftsbroschüre', 'Ferienwohnungen Broschüre'] },
  { id: 'public_historical_pdf', label: 'historical public PDF', terms: ['Ferienwohnung PDF', 'Unterkünfte historisch PDF'] },
  { id: 'municipal_tourism_archive', label: 'municipal and tourism archive', terms: ['Gemeinde Tourismus Unterkünfte Archiv', 'Tourismus Ferienwohnungen Archiv'] },
  { id: 'owner_website_history', label: 'independent owner websites and older pages', terms: ['Ferienwohnung privat früher', 'Ferienhaus Vermieter Website'] },
  { id: 'local_classified_archive', label: 'local classified and publication archive', terms: ['Ferienwohnung Kleinanzeige', 'Ferienhaus Inserat'] },
  { id: 'web_archive', label: 'web archive snapshots', terms: ['Ferienwohnung Webarchiv', 'Unterkunft archivierte Website'] },
  { id: 'historic_rental_offer', label: 'historical rental offer', terms: ['Ferienwohnung mieten alte Anzeige', 'Ferienhaus saisonal vermieten'] },
] as const;

function normalized(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').toLocaleLowerCase('de-CH').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function createImmoGRLocalityProfile(
  locality: ImmoGRLocality,
  options: { aliases?: string[]; excludedLocalities?: string[]; researchStartYear?: number; researchEndYear?: number } = {},
): ImmoGRLocalityProfile {
  const currentYear = new Date().getFullYear();
  const endYear = Math.max(1900, Math.min(currentYear + 1, Math.floor(options.researchEndYear ?? currentYear)));
  const startYear = Math.max(1900, Math.min(endYear, Math.floor(options.researchStartYear ?? endYear - 20)));
  const aliases = [...new Set((options.aliases || []).map(value => String(value).trim()).filter(value => value && normalized(value) !== normalized(locality.name)))];
  const excludedLocalities = [...new Set((options.excludedLocalities || []).map(value => String(value).trim()).filter(value => value && normalized(value) !== normalized(locality.name)))];
  return {
    localityId: locality.id,
    canonicalName: locality.name,
    canton: locality.canton,
    aliases,
    excludedLocalities,
    researchStartYear: startYear,
    researchEndYear: endYear,
    boundaryPolicy: 'canonical_locality_only',
    sourcePriority: [
      'historical_accommodation_directory',
      'historical_brochure',
      'public_historical_pdf',
      'municipal_tourism_archive',
      'owner_website_history',
      'local_classified_archive',
      'web_archive',
      'historic_rental_offer',
    ],
  };
}

/** Discovery seeds search historical/local source families; they are not portal inventory searches. */
export function buildHistoricalSourceDiscoverySeeds(profile: ImmoGRLocalityProfile): HistoricalDiscoverySeed[] {
  const localityNames = [profile.canonicalName, ...profile.aliases];
  const yearRange = profile.researchStartYear + '-' + profile.researchEndYear;
  const seeds: HistoricalDiscoverySeed[] = [];
  const seen = new Set<string>();
  for (const family of SOURCE_FAMILIES) {
    for (const term of family.terms) {
      for (const name of localityNames) {
        const query = '"' + name + '" ' + term + ' ' + yearRange;
        const key = normalized(query);
        if (seen.has(key)) continue;
        seen.add(key);
        seeds.push({
          label: profile.canonicalName + ' — ' + family.label + ' — ' + term,
          url: 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query),
          sourceId: family.id,
          format: 'html',
        });
      }
    }
  }
  return seeds;
}

export const historicalDiscoverySourceFamilies = SOURCE_FAMILIES.map(family => ({
  id: family.id,
  label: family.label,
  queryTerms: [...family.terms],
}));
