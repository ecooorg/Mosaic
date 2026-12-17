#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.env.PRODUCT_LAB_OUT_DIR || 'artifacts/product-lab');
// A run that produced no evidence is a failed run.
if (!fs.existsSync(dir)) process.exit(1);
const reports = fs.readdirSync(dir).filter(name => /^[0-9a-f-]{36}\.json$/i.test(name)).sort();
if (!reports.length) process.exit(1);
const reportPath = path.join(dir, reports.at(-1));
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const browserPath = path.join(dir, 'architect-browser-report.json');
if (fs.existsSync(browserPath)) {
  const browser = JSON.parse(fs.readFileSync(browserPath, 'utf8'));
  const architect = report.workspaces?.architect;
  if (architect) {
    architect.browser = browser;
    architect.status = architect.status === 'FAIL' || browser.status === 'FAIL' ? 'FAIL'
      : architect.status === 'BLOCKED' || browser.status === 'NOT_RUN' ? 'PARTIAL'
      : architect.status === 'OBSERVED' && browser.status === 'PASS' ? 'PASS' : 'PARTIAL';
    architect.qualityAssessment = browser.status === 'PASS'
      ? 'Archive integrity, isolated build and browser user flows passed. AI code review and broader cross-browser coverage remain separate evidence.'
      : 'Browser evidence did not pass all user flows; inspect browser report and build evidence.';
  }
} else if (report.workspaces?.architect) {
  report.workspaces.architect.browser = { status: 'NOT_RUN', reason: 'No Architect browser report was produced.' };
  report.workspaces.architect.status = report.workspaces.architect.status === 'FAIL' ? 'FAIL' : 'PARTIAL';
}
const userBrowserPath = path.join(dir, 'user-browser-report.json');
if (fs.existsSync(userBrowserPath)) {
  const userBrowser = JSON.parse(fs.readFileSync(userBrowserPath, 'utf8'));
  report.workspaces.simple = report.workspaces.simple || {};
  const chatUiPass = userBrowser.checks?.appRendered === true && userBrowser.checks?.simpleFirstAnswer === true
    && userBrowser.checks?.simpleFollowupAnswer === true && userBrowser.checks?.expertModeNavigation === true
    && (!Array.isArray(userBrowser.errors) || userBrowser.errors.length === 0);
  report.workspaces.simple.userInterface = { ...userBrowser, status: chatUiPass ? 'PASS' : 'PARTIAL' };
  if (!chatUiPass && report.workspaces.simple.status === 'OBSERVED') report.workspaces.simple.status = 'PARTIAL';
} else if (report.workspaces.simple) {
  report.workspaces.simple.userInterface = { status: 'NOT_RUN', reason: 'No real-app browser report was produced.' };
  report.workspaces.simple.status = report.workspaces.simple.status === 'BLOCKED' ? 'BLOCKED' : 'PARTIAL';
}
const immogrUiPath = path.join(dir, 'user-browser-report.json');
if (fs.existsSync(immogrUiPath)) {
  const ui = JSON.parse(fs.readFileSync(immogrUiPath, 'utf8')).immogr;
  if (ui && report.workspaces.immogr) {
    report.workspaces.immogr.userInterface = ui;
    if (ui.local?.status === 'OBSERVED' || ui.local?.status === 'PASS') report.workspaces.immogr.localSearchStatus = 'OBSERVED';
    if (ui.external?.status === 'OBSERVED') report.workspaces.immogr.externalSearchStatus = 'OBSERVED';
    report.workspaces.immogr.status = ui.status === 'PASS' && report.workspaces.immogr.localSearchStatus === 'OBSERVED' ? 'OBSERVED' : 'PARTIAL';
  }
}
report.finishedAt = new Date().toISOString();
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
const summaryPath = path.join(dir, reportPath.replace(/\.json$/, '.md').split('/').at(-1));
if (fs.existsSync(summaryPath)) {
  let summary = fs.readFileSync(summaryPath, 'utf8');
  summary = summary.replace(/\| architect \| [^\n]+/, `| architect | ${report.workspaces.architect.status} | archive + browser: ${report.workspaces.architect.browser?.status || 'NOT_RUN'} |`);
  summary += '\n\n## Final user-outcome evidence\n\n';
  summary += Object.entries(report.workspaces).map(([name, value]) => `- **${name}:** ${value.status}`).join('\n') + '\n';
  fs.writeFileSync(summaryPath, summary);
}
console.log('PRODUCT_LAB_FINAL_REPORT_JSON=' + JSON.stringify(report));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '\n## Final Product Lab statuses\n\n' +
  Object.entries(report.workspaces).map(([name, value]) => `- **${name}:** ${value.status}`).join('\n') + '\n');

// The workflow is the functional gate: any workspace that did not work turns it red.
// Model-judge opinions stay visible as warnings; they are not a functional failure.
for (const [name, value] of Object.entries(report.workspaces)) {
  const judge = value.metrics?.aiJudge?.status;
  if (judge && judge !== 'PASS') console.log(`::warning title=Product Lab ${name}::AI quality assessment is ${judge}`);
  if (!['PASS', 'OBSERVED'].includes(value.status)) {
    console.log(`::error title=Product Lab ${name}::workspace status is ${value.status}`);
    process.exitCode = 1;
  }
}
