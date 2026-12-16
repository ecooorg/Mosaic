import { readFile } from 'node:fs/promises';
import { crawlRegisteredSources } from '../server/immogr/source-first.ts';

const manifest = JSON.parse(await readFile(new URL('../config/immogr/tschiertschen-benchmark-targets.json', import.meta.url), 'utf8'));
const reference = manifest.targets.find((target) => target.benchmarkId === 'tschiertschen-01');
const detail = reference?.sourceUrls.find((source) => source.url.includes('/ukv/house/'));
if (!detail) throw new Error('The registered Montalin public detail URL is missing from the source manifest.');

const report = await crawlRegisteredSources([{
  benchmarkId: reference.benchmarkId,
  benchmarkTitle: reference.benchmarkTitle,
  sourceUrls: [detail],
}], { concurrency: 1, timeoutMs: 14000 });

const result = {
  mode: 'standalone_source_first',
  providerCalls: 0,
  legacyEngineInvoked: false,
  registeredUrls: report.summary.uniqueSourceUrls,
  fetchedPages: report.summary.fetchedPages,
  sourceCards: report.cards.length,
  observations: report.observations.map(({ requestedUrl, status, reason, httpStatus, pageTitle, cardCreated }) => ({
    requestedUrl, status, reason, httpStatus, pageTitle, cardCreated,
  })),
};
console.log(JSON.stringify(result, null, 2));
if (report.summary.fetchedPages === 0 || report.cards.length === 0) process.exitCode = 1;
