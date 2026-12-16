export type BenchmarkTarget = { benchmarkId: string; benchmarkTitle: string };
export type BenchmarkCard = { id: string; title: string; url: string; description?: string };
export type BenchmarkMatch = { benchmarkId: string; benchmarkTitle: string; matchedCardId: string | null; matchedCardTitle: string | null; matchedCardUrl: string | null; matchedCardEvidence: string | null; score: number; status: 'matched' | 'missing' };
function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/ferienwohnung|ferienhaus|ferienunterkunft|unterkunft|chalet|apartment|appartement|maien[sä]ss|holiday home|holiday apartment/g, ' ')
    .replace(/tschiertschen|praden/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
function score(a: string, b: string): number {
  const na = normalize(a), nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const aa = new Set(na.split(/\s+/).filter(x => x.length > 1));
  const bb = new Set(nb.split(/\s+/).filter(x => x.length > 1));
  const intersection = [...aa].filter(x => bb.has(x)).length;
  const union = new Set([...aa, ...bb]).size;
  const jaccard = union ? intersection / union : 0;
  const targetCoverage = aa.size ? intersection / aa.size : 0;
  return 0.65 * targetCoverage + 0.35 * jaccard;
}
/** Offline evaluation only: targets are labels and are never passed into the crawler. */
export function compareSourceCardsToBenchmark(targets: readonly BenchmarkTarget[], cards: readonly BenchmarkCard[], threshold = 0.30): { targetCount: number; cardCount: number; matchedCount: number; recall: number; matches: BenchmarkMatch[]; extraCards: BenchmarkCard[] } {
  const candidates = targets.flatMap(target => cards.map(card => ({ target, card, score: score(target.benchmarkTitle, card.title + ' ' + (card.description || '')) }))).filter(item => item.score >= threshold).sort((a,b)=>b.score-a.score);
  const usedTargets = new Set<string>(), usedCards = new Set<string>();
  const assigned = new Map<string, { card: BenchmarkCard; score: number }>();
  for (const candidate of candidates) { if (usedTargets.has(candidate.target.benchmarkId) || usedCards.has(candidate.card.id)) continue; usedTargets.add(candidate.target.benchmarkId); usedCards.add(candidate.card.id); assigned.set(candidate.target.benchmarkId,{card:candidate.card,score:candidate.score}); }
  const matches = targets.map(target => { const item=assigned.get(target.benchmarkId); return { benchmarkId:target.benchmarkId,benchmarkTitle:target.benchmarkTitle,matchedCardId:item?.card.id||null,matchedCardTitle:item?.card.title||null,matchedCardUrl:item?.card.url||null,matchedCardEvidence:item?.card.description||null,score:item?.score||0,status:item?'matched' as const:'missing' as const }; });
  const matchedCount=matches.filter(m=>m.status==='matched').length;
  return { targetCount:targets.length,cardCount:cards.length,matchedCount,recall:targets.length?matchedCount/targets.length:0,matches,extraCards:cards.filter(card=>!usedCards.has(card.id)) };
}
