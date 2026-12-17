#!/usr/bin/env node
/** User-visible Mosaic browser journey: real Pages UI, guest chat, and mode navigation. */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { productLabAuthorizationHeader } from './product-lab-auth.mjs';

const appUrl = String(process.env.PRODUCT_LAB_APP_URL || 'https://ecooorg.github.io/Mosaic/').replace(/\/+$/, '') + '/';
const out = path.resolve(process.env.PRODUCT_LAB_OUT_DIR || 'artifacts/product-lab');
const report = { status: 'NOT_RUN', appUrl: new URL(appUrl).origin, checks: {}, latencyMs: {}, errors: [], expectedResponses: [] };
const lab = JSON.parse(fs.readFileSync(new URL('../config/product-lab-scenarios.json', import.meta.url), 'utf8'));
const { defaultLocalityId, defaultLocalityName } = lab.workspaces.immogr;
const prompt1 = 'Explain in simple language the difference between revenue and profit, with a short numeric example.';
const prompt2 = 'For a small coffee shop, name three fixed costs and one practical way to reduce each without hurting customer experience.';

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1365, height: 900 } });
    await context.route('**/api/immogr/search-all*', async route => route.continue({
      headers: { ...route.request().headers(), authorization: await productLabAuthorizationHeader() },
    }));
    await context.addInitScript(() => {
      localStorage.setItem('mosaic-guest-mode', '1');
      sessionStorage.setItem('mosaic-guest-mode', '1');
      sessionStorage.removeItem('biforge-start-mode');
    });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(String(error.message).slice(0, 200)));
    page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource/i.test(message.text())) report.errors.push(String(message.text()).slice(0, 200)); });
    page.on('response', response => {
      if (response.status() < 400) return;
      const url = new URL(response.url());
      const expected = response.status() === 404 && /(?:favicon|apple-touch-icon)/i.test(url.pathname);
      const entry = { status: response.status(), path: url.pathname };
      if (expected) report.expectedResponses.push(entry);
      else report.errors.push(JSON.stringify(entry));
    });
    await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(1200);
    const guestButton = page.getByRole('button', { name: /continue as guest/i });
    if (await guestButton.count()) await guestButton.click();
    await page.waitForTimeout(500);
    report.checks.appRendered = await page.locator('body').innerText().then(text => text.trim().length > 30);
    const simpleMode = page.getByTestId('start-mode-simple');
    if (await simpleMode.count()) await simpleMode.click();
    await page.waitForTimeout(500);
    const start = page.locator('[data-testid="start-conversation"], .simple-start-btn').first();
    if (await start.count()) await start.click();
    const textbox = page.locator('textarea').last();
    if (await textbox.count()) {
      await textbox.waitFor({ state: 'visible', timeout: 15000 });
      await textbox.fill(prompt1);
      const send = page.getByRole('button', { name: /^send/i }).last();
      const started = Date.now();
      await send.click();
      await page.locator('.conversation-message.assistant .conversation-message-text').last().waitFor({ state: 'visible', timeout: 90000 }).catch(() => {});
      await page.waitForFunction(() => {
        const nodes = [...document.querySelectorAll('.conversation-message.assistant .conversation-message-text')];
        return nodes.some(node => node.textContent && node.textContent.trim().length > 80);
      }, null, { timeout: 90000 }).catch(() => {});
      report.latencyMs.simpleFirstAnswer = Date.now() - started;
      const messages = await page.locator('.conversation-message.assistant .conversation-message-text').allInnerTexts();
      const answer = messages.at(-1) || '';
      report.checks.simpleFirstAnswer = answer.length > 80 && !/could not complete|AI service could not/i.test(answer);
      report.evidence = { simplePrompt: prompt1, simpleAnswer: answer.slice(0, 5000) };
      if (report.checks.simpleFirstAnswer) {
        await textbox.fill(prompt2);
        const followupStarted = Date.now();
        await send.click();
        await page.waitForTimeout(1000);
        await page.waitForFunction(() => {
          const nodes = [...document.querySelectorAll('.conversation-message.assistant .conversation-message-text')];
          return nodes.length >= 2 && (nodes.at(-1)?.textContent || '').trim().length > 80;
        }, null, { timeout: 90000 }).catch(() => {});
        report.latencyMs.simpleFollowupAnswer = Date.now() - followupStarted;
        const followupMessages = await page.locator('.conversation-message.assistant .conversation-message-text').allInnerTexts();
        const followup = followupMessages.at(-1) || '';
        report.checks.simpleFollowupAnswer = followup.length > 80;
        report.evidence.simpleFollowup = followup.slice(0, 5000);
      } else report.checks.simpleFollowupAnswer = false;
    } else {
      report.checks.simpleFirstAnswer = false;
      report.checks.simpleFollowupAnswer = false;
      report.errors.push('SIMPLE_CHAT_TEXTAREA_NOT_FOUND');
    }
    const modeButton = page.getByTestId('mode-menu-button');
    if (await modeButton.count()) {
      await modeButton.click();
      const expert = page.getByTestId('mode-item-expert');
      if (await expert.count()) { await expert.click(); await page.waitForTimeout(700); }
      report.checks.expertModeNavigation = await page.locator('body').innerText().then(text => /Expert|Understand|Explore/i.test(text));
    } else report.checks.expertModeNavigation = false;
    report.immogr = { status: 'NOT_RUN', localityId: defaultLocalityId };
    try {
      await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const startImmoGR = page.getByTestId('start-immogr');
      await startImmoGR.waitFor({ state: 'visible', timeout: 30000 });
      await startImmoGR.click();
      await page.locator('[data-testid="immogr-root"]').waitFor({ state: 'visible', timeout: 30000 });
      await page.waitForTimeout(1200);
      await page.getByTestId('immogr-locality-select').click();
      await page.getByTestId('immogr-locality-clear-all').click();
      const localityLabel = page.locator('[data-testid="immogr-locality-picker"] label').filter({ hasText: new RegExp(`^${defaultLocalityName}$`) }).first();
      await localityLabel.locator('input').check();
      await page.getByTestId('immogr-locality-apply').click();
      await page.getByTestId('immogr-source-first-search').click();
      await page.locator('[data-testid="immogr-processing-result"]').waitFor({ state: 'visible', timeout: 90000 });
      const localResult = await page.locator('[data-testid="immogr-processing-result"]').innerText();
      const localCards = await page.locator('[data-testid="immogr-property-card"]').count().catch(() => 0);
      report.immogr.local = { status: /Local archive refreshed/i.test(localResult) ? 'OBSERVED' : 'FAIL',
        cardsVisible: localCards, result: localResult.slice(0, 1500) };
      // External discovery is explicitly guest-enabled and rate-limited by the Worker.
      await page.getByTestId('immogr-external-search').click();
      await page.waitForFunction(() => {
        const node = document.querySelector('[data-testid="immogr-processing-result"]');
        return Boolean(node && /External discovery checked|External source collection/i.test(node.textContent || ''));
      }, null, { timeout: 360000 }).catch(() => {});
      const externalResult = await page.locator('[data-testid="immogr-processing-result"]').innerText().catch(() => '');
      const candidates = await page.locator('[data-testid="immogr-external-candidates"] article').count().catch(() => 0);
      const completed = /External discovery checked|External source collection/i.test(externalResult);
      const counts = externalResult.match(/found (\d+) listing candidates, staged (\d+) new and refreshed (\d+) existing leads/i);
      report.immogr.external = { status: completed ? 'OBSERVED' : 'FAIL', sampleStatus: candidates > 0 ? 'SCORED' : 'NO_RESULTS',
        resultsCount: counts ? Number(counts[1]) : candidates, newLeads: counts ? Number(counts[2]) : null,
        updatedLeads: counts ? Number(counts[3]) : null, result: externalResult.slice(0, 2000),
        visibleCandidateCards: candidates, autoImportedIntoCanonicalRegistry: false };
      report.immogr.status = report.immogr.local.status === 'OBSERVED' && report.immogr.external.status === 'OBSERVED'
        && report.immogr.external.sampleStatus === 'SCORED' ? 'PASS'
        : report.immogr.external.status === 'OBSERVED' ? 'PARTIAL' : 'FAIL';
    } catch (error) {
      report.immogr.status = 'FAIL';
      report.immogr.error = String(error.message || error).slice(0, 300);
    }
    await page.screenshot({ path: path.join(out, 'mosaic-user-browser.png'), fullPage: true }).catch(() => {});
    report.errors = [...new Set(report.errors)].slice(0, 30);
    const required = ['appRendered', 'simpleFirstAnswer', 'simpleFollowupAnswer', 'expertModeNavigation'];
    const passed = required.filter(key => report.checks[key] === true).length;
    report.status = passed === required.length && report.errors.length === 0 && report.immogr?.status === 'PASS' ? 'PASS' : passed ? 'PARTIAL' : 'FAIL';
    report.checks.passCount = passed;
    report.checks.total = required.length;
    fs.writeFileSync(path.join(out, 'user-browser-report.json'), JSON.stringify(report, null, 2));
    console.log('PRODUCT_LAB_USER_BROWSER_REPORT_JSON=' + JSON.stringify(report));
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n## Mosaic user-interface browser journey\n\nStatus: **${report.status}**\n\n${JSON.stringify(report.checks, null, 2)}\n`);
    await context.close();
  } finally { await browser.close(); }
}
main().catch(error => {
  report.status = 'FAIL'; report.errors.push(String(error.message || error).slice(0, 300));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'user-browser-report.json'), JSON.stringify(report, null, 2));
  console.log('PRODUCT_LAB_USER_BROWSER_REPORT_JSON=' + JSON.stringify(report));
  process.exitCode = 1;
});
