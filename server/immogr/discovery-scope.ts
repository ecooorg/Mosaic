export type DiscoverySourceInput = { id: string; name: string; homepageUrl?: string; };
export type DiscoverySourceScope = { id: string; name: string; host: string; };
export type DiscoverySourceScopeResult =
  | { ok: true; sources: DiscoverySourceScope[] }
  | { ok: false; error: string };

function normalizedHost(value: string): string | null {
  try {
    const url = new URL(value.includes('://') ? value : 'https://' + value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch { return null; }
}

/** Resolve the owner's selected source IDs to exact source host scopes. */
export function resolveDiscoverySourceScope(
  sourceIds: unknown,
  registry: readonly DiscoverySourceInput[],
): DiscoverySourceScopeResult {
  if (!Array.isArray(sourceIds) || sourceIds.length === 0) {
    return { ok: false, error: 'Select at least one source in ImmoGR search settings.' };
  }
  if (sourceIds.length > registry.length || sourceIds.some((id) => typeof id !== 'string' || !id.trim())) {
    return { ok: false, error: 'The selected source list is invalid.' };
  }
  const uniqueIds = [...new Set(sourceIds as string[])];
  const selected: DiscoverySourceScope[] = [];
  for (const id of uniqueIds) {
    const source = registry.find((item) => item.id === id);
    if (!source) return { ok: false, error: 'The selected source list contains an unknown source.' };
    const host = source.homepageUrl ? normalizedHost(source.homepageUrl) : null;
    if (!host) return { ok: false, error: 'A selected source is missing a valid homepage host: ' + source.name };
    selected.push({ id: source.id, name: source.name, host });
  }
  return { ok: true, sources: selected };
}

/** Filter grounded search results to only the hosts explicitly selected by the Owner. */
export function isDiscoveryUrlInScope(value: string, sources: readonly DiscoverySourceScope[]): boolean {
  let url: URL;
  try { url = new URL(value); } catch { return false; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  return sources.some((source) => host === source.host || host.endsWith('.' + source.host));
}

/** Locality aliases allow Tschiertschen-Praden while retaining exact token checks. */
export function pageMentionsSelectedLocality(pageText: string, localityNames: readonly string[]): boolean {
 const normalize=(v:string)=>v.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').toLocaleLowerCase('de-CH').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
 const hay=' '+normalize(pageText)+' ';
 const aliases:Record<string,string[]>={tschiertschen:['tschiertschen praden'],praden:['tschiertschen praden']};
 return localityNames.some(name=>[normalize(name.trim()),...(aliases[normalize(name.trim())]||[])].some(needle=>needle.length>2&&hay.includes(' '+needle+' ')));
}

/** Extract same-source HTTPS URLs from a public XML sitemap or sitemap index. */
export function extractImmoGRSitemapUrls(xml: string, sourceHost: string, maxUrls = 20000): string[] {
  const baseHost = sourceHost.toLowerCase().replace(/^www\./, '');
  const found = new Set<string>();
  for (const match of xml.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc>/gi)) {
    const raw = match[1].trim().replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
    try {
      const url = new URL(raw);
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      if (url.protocol !== 'https:' || url.username || url.password || !(host === baseHost || host.endsWith('.' + baseHost))) continue;
      url.hash = '';
      found.add(url.toString());
      if (found.size >= Math.max(1, Math.min(maxUrls, 5000))) break;
    } catch { /* Ignore malformed sitemap entries. */ }
  }
  return [...found];
}

/** Reject only clearly identifiable Facebook personal-profile URLs, not public business pages. */
export function isFacebookPersonalProfileUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'facebook.com' && !host.endsWith('.facebook.com')) return false;
    const path = url.pathname.toLowerCase();
    return path === '/profile.php' || path === '/user.php' || path.startsWith('/people/') || /^\/\d{6,}(?:\/|$)/.test(path) || url.searchParams.has('profile_id');
  } catch { return false; }
}
