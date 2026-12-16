import { readFileSync } from 'node:fs';
import path from 'node:path';

export type ArchiveLocalityProfile = {
  id: string;
  canonicalName: string;
  aliases: string[];
  postcodes: string[];
  archivePriority?: number;
  period?: { from: number; to: number };
  archiveState: string;
  sourceDomains?: Array<{ domain: string; localitySpecific: boolean; verification: string }>;
};

const LOCALITY_INDEX_PATH = path.resolve(process.cwd(), 'data/immogr/archive/locality-index.json');

function loadArchiveLocalities(): ArchiveLocalityProfile[] {
  const index = JSON.parse(readFileSync(LOCALITY_INDEX_PATH, 'utf8'));
  const targets = Array.isArray(index.targets) ? index.targets : [];
  return targets
    .filter((target: any) => target && target.archiveState === 'collecting' && target.id && target.canonicalName)
    .map((target: any) => ({
      id: String(target.id),
      canonicalName: String(target.canonicalName),
      aliases: Array.isArray(target.aliases) ? target.aliases.map(String) : [],
      postcodes: Array.isArray(target.postcodes) ? target.postcodes.map(String) : [],
      archivePriority: Number.isFinite(Number(target.archivePriority)) ? Number(target.archivePriority) : undefined,
      period: target.period && Number.isFinite(Number(target.period.from)) && Number.isFinite(Number(target.period.to)) ? { from: Number(target.period.from), to: Number(target.period.to) } : undefined,
      archiveState: String(target.archiveState),
      sourceDomains: Array.isArray(target.sourceDomains) ? target.sourceDomains.map((entry: any) => ({ domain: String(entry.domain || ''), localitySpecific: entry.localitySpecific === true, verification: String(entry.verification || 'pending') })).filter((entry: any) => entry.domain) : []
    }))
    .sort((a: ArchiveLocalityProfile, b: ArchiveLocalityProfile) =>
      (a.archivePriority ?? Number.MAX_SAFE_INTEGER) - (b.archivePriority ?? Number.MAX_SAFE_INTEGER)
    );
}

export const ARCHIVE_LOCALITIES = loadArchiveLocalities();
export const ARCHIVE_LOCALITY_IDS = ARCHIVE_LOCALITIES.map(locality => locality.id);

export function archivePeriodForLocality(localityId: string): { from: number; to: number } {
  const profile = ARCHIVE_LOCALITIES.find(locality => locality.id === localityId);
  return profile?.period || { from: 2006, to: 2026 };
}

export function normalizeLocalityText(value: string): string {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function includesWholePhrase(value: string, phrase: string): boolean {
  const haystack = ' ' + normalizeLocalityText(value) + ' ';
  const needle = ' ' + normalizeLocalityText(phrase) + ' ';
  return needle.length > 2 && haystack.includes(needle);
}

export function hasLocalitySignal(localityId: string, value: string): boolean {
  const profile = ARCHIVE_LOCALITIES.find(locality => locality.id === localityId);
  if (!profile) return false;
  // "Says" is also a common English verb. Only accept explicit place-name context.
  if (localityId === 'says') {
    const raw = String(value || '');
    return /\bSays(?:\s*,\s*|\s+)(?:GR|Graubünden|Graubunden|Grisons|Schweiz|Gemeinde|Ortsteil|Dorf|bei\s+Trimmis)\b/.test(raw)
      || /\b(?:Gemeinde|Ortsteil|Dorf)\s+Says\b/.test(raw)
      || /\bvillage of Says\b/i.test(raw);
  }
  const signals = [profile.id, profile.canonicalName, ...profile.aliases, ...profile.postcodes];
  return signals.some(signal => includesWholePhrase(value, signal));
}

export function inferLocalityFromText(value: string): string | null {
  const matches = ARCHIVE_LOCALITIES.filter(locality => hasLocalitySignal(locality.id, value));
  if (matches.length === 0) return null;
  const phraseLength = (locality: ArchiveLocalityProfile) => Math.max(...[locality.id, locality.canonicalName, ...locality.aliases, ...locality.postcodes].map(signal => normalizeLocalityText(signal).length));
  const longest = Math.max(...matches.map(phraseLength));
  const winners = matches.filter(locality => phraseLength(locality) === longest);
  return winners.length === 1 ? winners[0].id : null;
}
