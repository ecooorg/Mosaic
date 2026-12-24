#!/usr/bin/env node
// Keeps one GitHub issue open per failing workflow on main and closes it after the next successful run.
// Usage: node scripts/workflow-alerts.mjs   (env: GITHUB_TOKEN, GITHUB_REPOSITORY)
import { pathToFileURL } from 'node:url';

export const TITLE_PREFIX = 'Workflow failing: ';
const DECISIVE = new Set(['success', 'failure', 'timed_out', 'startup_failure']);

export function latestResults(runs) {
  const latest = new Map();
  for (const run of runs) {
    if (run.head_branch !== 'main' || !DECISIVE.has(run.conclusion)) continue;
    const seen = latest.get(run.name);
    if (!seen || run.created_at > seen.created_at) latest.set(run.name, run);
  }
  return latest;
}

export function planAlerts(runs, openIssues) {
  const open = new Map(openIssues.filter((i) => i.title.startsWith(TITLE_PREFIX)).map((i) => [i.title.slice(TITLE_PREFIX.length), i.number]));
  const actions = [];
  for (const [name, run] of latestResults(runs)) {
    const failed = run.conclusion !== 'success';
    if (failed && !open.has(name)) actions.push({ type: 'open', name, url: run.html_url });
    if (!failed && open.has(name)) actions.push({ type: 'close', name, number: open.get(name), url: run.html_url });
  }
  return actions;
}

async function main() {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo } = process.env;
  if (!token || !repo) throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY are required');
  const api = async (path, method = 'GET', body) => {
    const response = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${method} ${path}: HTTP ${response.status}`);
    return response.json();
  };
  const { workflows } = await api('/actions/workflows?per_page=100');
  const runs = [];
  // Per workflow, so that frequent workflows cannot push a rare failure (for example the nightly backup) out of view.
  for (const workflow of workflows.filter((w) => w.state === 'active')) {
    const page = await api(`/actions/workflows/${workflow.id}/runs?branch=main&status=completed&per_page=10`);
    runs.push(...page.workflow_runs.map((run) => ({ ...run, name: workflow.name })));
  }
  const issues = (await api('/issues?state=open&per_page=100')).filter((i) => !i.pull_request && i.user?.login === 'github-actions[bot]');
  for (const action of planAlerts(runs, issues)) {
    if (action.type === 'open') {
      await api('/issues', 'POST', { title: TITLE_PREFIX + action.name, body: `The latest run on \`main\` failed: ${action.url}\n\nThis issue closes automatically after the next successful run.` });
    } else {
      await api(`/issues/${action.number}/comments`, 'POST', { body: `Recovered: ${action.url}` });
      await api(`/issues/${action.number}`, 'PATCH', { state: 'closed', state_reason: 'completed' });
    }
    console.log(`${action.type}: ${action.name}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
