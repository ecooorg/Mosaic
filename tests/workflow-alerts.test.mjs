import test from 'node:test';
import assert from 'node:assert/strict';
import { TITLE_PREFIX, planAlerts } from '../scripts/workflow-alerts.mjs';
import { usageReport } from '../scripts/d1-usage-check.mjs';

const run = (name, conclusion, created_at, head_branch = 'main') => ({ name, conclusion, created_at, head_branch, html_url: `https://example.test/${name}/${created_at}` });

test('a failing workflow gets one issue and keeps it until a success', () => {
  const runs = [run('Deploy', 'success', '1'), run('Deploy', 'failure', '2')];
  assert.deepEqual(planAlerts(runs, []).map((a) => [a.type, a.name]), [['open', 'Deploy']]);
  assert.deepEqual(planAlerts(runs, [{ number: 7, title: TITLE_PREFIX + 'Deploy' }]), []);
});

test('the issue closes on recovery; cancelled runs and other branches are ignored', () => {
  const issues = [{ number: 7, title: TITLE_PREFIX + 'Deploy' }];
  assert.deepEqual(planAlerts([run('Deploy', 'failure', '1'), run('Deploy', 'success', '2'), run('Deploy', 'cancelled', '3')], issues).map((a) => [a.type, a.number]), [['close', 7]]);
  assert.deepEqual(planAlerts([run('Deploy', 'failure', '1', 'side'), run('Deploy', 'cancelled', '2')], []), []);
});

test('the database check warns from half of a daily limit, counted over all databases', () => {
  const [read, written] = usageReport([{ sum: { rowsRead: 1_500_000, rowsWritten: 10 } }, { sum: { rowsRead: 1_000_000, rowsWritten: 20 } }]);
  assert.deepEqual([read.used, read.warn, written.used, written.warn], [2_500_000, true, 30, false]);
  assert.equal(usageReport([]).some((item) => item.warn), false);
});
