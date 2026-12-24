/**
 * Source policy for search evidence (owner decision D-2026-11-04-02): nothing from domains controlled by the
 * authorities of Russia or Belarus reaches an answer. The lists are data (`config/source-policy.json`). Pure, no network.
 */
import policyData from '../config/source-policy.json' with { type: 'json' };

type PolicyFile = { groups: Record<string, { enabled: boolean; suffixes?: string[]; hosts?: string[] }> };

const zones = Object.values((policyData as PolicyFile).groups)
  .filter((group) => group.enabled)
  .flatMap((group) => [...(group.suffixes || []), ...(group.hosts || [])]);

/** True for a listed host or zone and every subdomain; never for a look-alike name. */
export function isExcludedSource(url: string): boolean {
  let host = '';
  try { host = new URL(url).hostname.toLowerCase().replace(/\.$/, ''); } catch { return false; }
  return zones.some((zone) => host === zone || host.endsWith(`.${zone}`));
}
