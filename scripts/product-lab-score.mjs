#!/usr/bin/env node
/**
 * Aggregate a completed Product Lab review-template JSON.
 * Human/independent reviewer scores are never inferred from raw model output.
 */
import fs from 'node:fs';
import path from 'node:path';

export function scoreProductLabReview(review) {
  if (!review || !Array.isArray(review.reviews)) throw new Error('INVALID_REVIEW_DOCUMENT');
  const rows = [];
  for (const item of review.reviews) {
    if (!item.workspace || !Array.isArray(item.criteria) || item.criteria.length === 0) {
      throw new Error('INVALID_REVIEW_ROW');
    }
    const values = item.criteria.map(criterion => criterion.score);
    for (const value of values) {
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > 4)) {
        throw new Error('SCORE_MUST_BE_INTEGER_0_TO_4_OR_NULL');
      }
    }
    const rated = values.filter(value => value !== null);
    rows.push({
      workspace: item.workspace,
      scenarioId: item.scenarioId,
      ratedCriteria: rated.length,
      totalCriteria: values.length,
      coverage: rated.length / values.length,
      mean: rated.length ? Math.round(rated.reduce((sum, value) => sum + value, 0) / rated.length * 100) / 100 : null,
      complete: rated.length === values.length,
    });
  }
  const workspaces = {};
  for (const workspace of [...new Set(rows.map(row => row.workspace))]) {
    const subset = rows.filter(row => row.workspace === workspace);
    const values = subset.flatMap(row => row.criteriaMean == null && row.mean != null ? [row.mean] : []);
    const rated = subset.filter(row => row.mean !== null);
    const allComplete = subset.length > 0 && subset.every(row => row.complete);
    const mean = values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 100) / 100 : null;
    workspaces[workspace] = {
      scenarios: subset.length,
      completedScenarios: subset.filter(row => row.complete).length,
      meanScore: mean,
      status: !allComplete ? 'INCOMPLETE' : mean >= 3 ? 'PASS' : 'NEEDS_ATTENTION',
    };
  }
  const complete = rows.length > 0 && rows.every(row => row.complete);
  const allMeans = rows.filter(row => row.mean !== null).map(row => row.mean);
  return {
    schemaVersion: 1,
    runId: review.runId || 'UNKNOWN',
    generatedAt: new Date().toISOString(),
    status: !complete ? 'INCOMPLETE' : allMeans.length && allMeans.reduce((sum, value) => sum + value, 0) / allMeans.length >= 3 ? 'PASS' : 'NEEDS_ATTENTION',
    workspaces,
    scenarios: rows,
    interpretation: 'PASS requires every rubric criterion to be scored and an average score of at least 3/4. This is reviewer evidence, not a statistical guarantee.',
  };
}

function main() {
  const input = process.argv[2];
  if (!input) {
    console.error('Usage: node scripts/product-lab-score.mjs <review-template.json>');
    process.exit(2);
  }
  const source = path.resolve(input);
  const review = JSON.parse(fs.readFileSync(source, 'utf8'));
  const result = scoreProductLabReview(review);
  const output = source.replace(/\.json$/i, '.scored.json');
  fs.writeFileSync(output, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  console.log(`Wrote ${output}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main();
