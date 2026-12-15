import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { crawlRegisteredSources } from '../server/immogr/source-first.ts';
import { compareSourceCardsToBenchmark } from '../server/immogr/benchmark-compare.ts';

const seeds = JSON.parse(await readFile(new URL('../config/immogr/tschiertschen-source-seeds.json', import.meta.url), 'utf8'));
const benchmark = JSON.parse(await readFile(new URL('../config/immogr/tschiertschen-benchmark-targets.json', import.meta.url), 'utf8'));
const runtimeTargets = seeds.seeds.map((seed, index) => ({
  benchmarkId: 'seed-' + index,
  benchmarkTitle: 'Seed is not a result',
  sourceUrls: [seed],
}));
const startedAt = new Date().toISOString();
const report = await crawlRegisteredSources(runtimeTargets, { concurrency: 5, timeoutMs: 14000, maxPages: 120 });
const benchmarkComparison = compareSourceCardsToBenchmark(
  benchmark.targets.map(({ benchmarkId, benchmarkTitle }) => ({ benchmarkId, benchmarkTitle })),
  report.cards.map(card => ({ id: card.id, title: card.title, url: card.url, description: card.excerpt })),
);
const output = {
  mode: 'independent_source_research_ci',
  startedAt,
  completedAt: new Date().toISOString(),
  runtimeSeedsUsed: seeds.seeds.length,
  benchmarkTargetsUsedForSearch: false,
  legacySearchInvoked: false,
  summary: report.summary,
  benchmarkComparison,
  cards: report.cards,
  observations: report.observations,
};
const json = JSON.stringify(output, null, 2);
const outputPath = process.argv[2];
if (outputPath) {
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, json + '\n');
}
console.log(json);
if (report.summary.fetchedPages === 0 || report.summary.sourceCards === 0) process.exitCode = 1;
