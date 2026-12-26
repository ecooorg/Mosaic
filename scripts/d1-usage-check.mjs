#!/usr/bin/env node
// Fails when today's database use reaches half of a free daily limit, so the failure alert warns before the lists stop
// loading (D-IMMOGR-070). The limits count for the whole account, over all databases, and reset at 00:00 UTC.
// Usage: node scripts/d1-usage-check.mjs   (env: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID)
import { pathToFileURL } from 'node:url';

export const DAILY_LIMITS = { rowsRead: 5_000_000, rowsWritten: 100_000 };
export const WARN_SHARE = 0.5;

export function usageReport(groups) {
  return Object.entries(DAILY_LIMITS).map(([key, limit]) => {
    const used = groups.reduce((sum, group) => sum + Number(group.sum?.[key] || 0), 0);
    return { key, used, limit, share: used / limit, warn: used >= limit * WARN_SHARE };
  });
}

async function main() {
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
  if (!token || !account) throw new Error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required');
  const today = new Date().toISOString().slice(0, 10);
  const query = 'query($account:String!,$day:Date!){viewer{accounts(filter:{accountTag:$account}){d1AnalyticsAdaptiveGroups(limit:1000,filter:{date_geq:$day,date_leq:$day}){sum{rowsRead rowsWritten} dimensions{databaseId}}}}}';
  const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { account, day: today } }),
  });
  const body = await response.json().catch(() => ({}));
  const groups = body.data?.viewer?.accounts?.[0]?.d1AnalyticsAdaptiveGroups;
  if (!response.ok || body.errors?.length || !groups) {
    throw new Error(`Database use could not be read (HTTP ${response.status}): ${String(body.errors?.[0]?.message || 'no data')}. The token needs the permission Account Analytics: Read.`);
  }
  const report = usageReport(groups);
  for (const item of report) console.log(`${today} ${item.key}: ${item.used} of ${item.limit} (${(item.share * 100).toFixed(1)}%)`);
  const over = report.filter((item) => item.warn);
  if (over.length) {
    console.log(`::error title=Database daily limit::${over.map((item) => `${item.key} is at ${Math.round(item.share * 100)}%`).join(', ')}; the lists stop loading at 100% until 00:00 UTC.`);
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
