export type ProviderDiscoverySeed = { label: string; url: string; sourceId: string; format: 'html' | 'pdf' };
export type ProviderDiscoverySearch = {
  sourceId: string; label: string; query: string; status: string; provider?: string; reason?: string;
  chain?: Array<{ provider: string; outcome: string; detail?: string; latencyMs?: number }>;
  sources: Array<{ title: string; url: string; snippet?: string }>;
};
export type ProviderDiscoverySource = { label: string; title: string; url: string; snippet: string; sourceId: string; format: 'html' | 'pdf'; provider: string; query: string };
export type ProviderDiscoveryOutcome = 'succeeded_with_sources' | 'no_grounding' | 'provider_failed' | 'skipped';
export type ProviderDiscoverySummary = { attempted:number; succeededWithSources:number; noGrounding:number; providerFailed:number; skipped:number; unsuccessful:number; sourcesFound:number; coverageComplete:boolean };
export function classifyProviderDiscoverySearch(search: ProviderDiscoverySearch): ProviderDiscoveryOutcome {
 if ((search.status === 'used' || search.status === 'used_weak') && (search.sources || []).length > 0) return 'succeeded_with_sources';
 if (search.status === 'no_grounding' || ((search.status === 'used' || search.status === 'used_weak') && !(search.sources || []).length)) return 'no_grounding';
 if (search.status === 'skipped') return 'skipped';
 return 'provider_failed';
}
export function summarizeProviderDiscovery(searches: readonly ProviderDiscoverySearch[], plannedQueries = searches.length): ProviderDiscoverySummary {
 const counts:ProviderDiscoverySummary={attempted:searches.length,succeededWithSources:0,noGrounding:0,providerFailed:0,skipped:0,unsuccessful:0,sourcesFound:0,coverageComplete:false};
 for(const search of searches){const outcome=classifyProviderDiscoverySearch(search);
  if(outcome==='succeeded_with_sources')counts.succeededWithSources++;else if(outcome==='no_grounding')counts.noGrounding++;else if(outcome==='skipped')counts.skipped++;else counts.providerFailed++;
  counts.unsuccessful=counts.attempted-counts.succeededWithSources;
  counts.sourcesFound+=(search.sources||[]).length;
 }
 counts.coverageComplete=plannedQueries>0&&searches.length===plannedQueries&&counts.succeededWithSources===plannedQueries&&counts.sourcesFound>0;
 return counts;
}

function queryFromSeed(seed: ProviderDiscoverySeed): string {
  try { return new URL(seed.url).searchParams.get('q')?.trim() || ''; } catch { return ''; }
}

/** Combine the related historical terms per source family into one bounded provider request. */
export function buildProviderDiscoveryQueries(seeds: readonly ProviderDiscoverySeed[]): Array<{ sourceId: string; label: string; query: string }> {
  const groups = new Map<string, { label: string; queries: string[] }>();
  for (const seed of seeds) {
    const query = queryFromSeed(seed);
    if (!query) continue;
    const group = groups.get(seed.sourceId) || { label: seed.label, queries: [] };
    if (!group.queries.includes(query)) group.queries.push(query);
    groups.set(seed.sourceId, group);
  }
  return [...groups.entries()].map(([sourceId, group]) => ({
    sourceId, label: group.label,
    query: (group.queries.length > 1 ? group.queries.slice(0, 2).map(value => '(' + value + ')').join(' OR ') : group.queries[0]).slice(0, 900),
  }));
}

function isPublicSourceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (/(^|\.)(duckduckgo|google|bing|search\.brave)\.[a-z.]+$/.test(host) || host === 'html.duckduckgo.com') return false;
    return true;
  } catch { return false; }
}

/** Convert carousel results to crawlable source URLs; search result pages themselves never enter the source queue. */
export function collectProviderDiscoverySources(searches: readonly ProviderDiscoverySearch[]): ProviderDiscoverySource[] {
  const found = new Map<string, ProviderDiscoverySource>();
  for (const search of searches) {
    if (search.status !== 'used' && search.status !== 'used_weak') continue;
    for (const source of (search.sources || []).slice(0, 8)) {
      if (!isPublicSourceUrl(source.url)) continue;
      const url = new URL(source.url).toString();
      const key = url.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
      if (found.has(key)) continue;
      found.set(key, {
        label: search.label, title: String(source.title || '').slice(0, 180),
        url, snippet: String(source.snippet || '').slice(0, 500),
        sourceId: search.sourceId + ':' + String(search.provider || 'unknown'),
        format: /\.pdf(?:$|[?#])/i.test(new URL(url).pathname) ? 'pdf' : 'html',
        provider: String(search.provider || 'unknown'), query: search.query.slice(0, 900),
      });
    }
  }
  return [...found.values()];
}
