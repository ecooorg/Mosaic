#!/usr/bin/env node
/**
 * Runs the Product Lab task-manager artifact in an isolated, network-denied browser.
 * Generated source is never executed on the Mosaic application host.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { chromium } from 'playwright';

const input = process.argv[2] || path.resolve('artifacts/product-lab/architect-artifact.zip');
const archivePath = path.resolve(input);
const outputDir = path.dirname(archivePath);
const report = { status: 'NOT_RUN', archive: archivePath, checks: {}, errors: [], blockedExternalRequests: 0 };

function command(bin, args, options = {}) {
  const result = spawnSync(bin, args, { encoding: 'utf8', timeout: 8 * 60_000, ...options });
  return { status: result.status === 0 ? 'PASS' : 'FAIL', code: result.status, stdout: String(result.stdout || '').slice(-3000), stderr: String(result.stderr || '').slice(-3000) };
}
function inside(root, candidate) { return candidate === root || candidate.startsWith(root + path.sep); }

async function main() {
  if (!fs.existsSync(archivePath)) {
    report.status = 'NOT_RUN'; report.errors.push('ARCHITECT_ARTIFACT_NOT_PRESENT');
    console.log('ARCHITECT_BROWSER_REPORT_JSON=' + JSON.stringify(report)); return;
  }
  const bytes = fs.readFileSync(archivePath);
  if (bytes.byteLength > 25 * 1024 * 1024) throw new Error('ARCHIVE_EXCEEDS_25MB');
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const entries = Object.values(zip.files).filter(file => !file.dir);
  const totalUncompressed = entries.reduce((sum, file) => sum + Number(file._data?.uncompressedSize || 0), 0);
  if (entries.length > 500 || totalUncompressed > 100 * 1024 * 1024) throw new Error('ARCHIVE_RESOURCE_LIMIT_EXCEEDED');
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-product-lab-'));
  const projectRoot = path.join(tempRoot, 'project');
  fs.mkdirSync(projectRoot, { recursive: true });
  for (const entry of entries) {
    if (entry.name.startsWith('/') || entry.name.includes('\\') || entry.name.split('/').includes('..')) throw new Error('UNSAFE_ARCHIVE_PATH');
    const target = path.resolve(projectRoot, entry.name);
    if (!inside(projectRoot, target)) throw new Error('ARCHIVE_PATH_ESCAPE');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, await entry.async('nodebuffer'));
  }
  const packageFile = entries.find(entry => /(^|\/)package\.json$/i.test(entry.name));
  const indexFile = entries.find(entry => /(^|\/)index\.html$/i.test(entry.name));
  if (!indexFile) throw new Error('ARCHIVE_INDEX_HTML_MISSING');
  const rootEntry = packageFile || indexFile;
  const appRoot = path.dirname(path.join(projectRoot, rootEntry.name));
  report.archive = { fileCount: entries.length, bytes: bytes.byteLength, totalUncompressedBytes: totalUncompressed, appRoot: path.relative(projectRoot, appRoot) || '.' };

  let packageJson = null;
  if (packageFile) {
    packageJson = JSON.parse(await zip.file(packageFile.name).async('string'));
    const hasLock = entries.some(entry => /(^|\/)package-lock\.json$/i.test(entry.name));
    if (hasLock) {
      report.checks.dependencyInstall = command('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--userconfig=/dev/null', '--globalconfig=/dev/null'], {
        cwd: appRoot, env: { PATH: process.env.PATH, HOME: tempRoot, CI: 'true', npm_config_update_notifier: 'false' },
      });
    } else if (!Object.keys(packageJson.dependencies || {}).length && !Object.keys(packageJson.devDependencies || {}).length) {
      report.checks.dependencyInstall = { status: 'PASS', reason: 'No dependencies declared; static app needs no installation.' };
    } else {
      report.checks.dependencyInstall = { status: 'NOT_RUN', reason: 'package-lock.json missing; reproducible npm ci is unavailable.' };
    }
    if (report.checks.dependencyInstall.status === 'PASS' && packageJson.scripts?.build) {
      report.checks.build = command('docker', [
        'run', '--rm', '--pull=missing', '--network=none', '--memory=1g', '--cpus=2', '--pids-limit=128',
        '--read-only', '--security-opt=no-new-privileges', '--cap-drop=ALL', '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m',
        '--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
        '--env', 'HOME=/tmp', '--mount', `type=bind,src=${appRoot},dst=/workspace`,
        '--workdir', '/workspace', 'node:22-bookworm', 'npm', 'run', 'build',
      ], { cwd: appRoot, env: { PATH: process.env.PATH, HOME: tempRoot, CI: 'true' } });
    } else {
      report.checks.build = { status: 'NOT_RUN', reason: packageJson.scripts?.build ? 'Dependency installation did not pass.' : 'No build script declared.' };
    }
  } else {
    report.checks.dependencyInstall = { status: 'PASS', reason: 'Dependency-free static HTML/CSS/JS app; no package.json is required.' };
    report.checks.build = { status: 'PASS', reason: 'Static app: index.html and referenced assets are served directly; no compilation step is required.' };
  }

  const siteRoot = fs.existsSync(path.join(appRoot, 'dist', 'index.html')) ? path.join(appRoot, 'dist')
    : fs.existsSync(path.join(appRoot, 'index.html')) ? appRoot : path.dirname(path.join(projectRoot, indexFile.name));
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET') { res.writeHead(405); res.end(); return; }
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch { res.writeHead(400); res.end(); return; }
    const file = path.resolve(siteRoot, '.' + pathname);
    if (!inside(siteRoot, file)) { res.writeHead(403); res.end(); return; }
    const target = fs.existsSync(file) && fs.statSync(file).isDirectory() ? path.join(file, 'index.html') : file;
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(target)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(target).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const origin = `http://127.0.0.1:${address.port}`;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.route('**/*', route => {
      if (route.request().url().startsWith(origin + '/')) return route.continue();
      report.blockedExternalRequests++;
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(`pageerror:${String(error.message).slice(0, 180)}`));
    page.on('console', message => { if (message.type() === 'error') report.errors.push(`console:${String(message.text()).slice(0, 180)}`); });
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(700);
    report.checks.pageRendered = await page.locator('body').innerText().then(text => text.trim().length > 20);
    const taskText = 'Mosaic Product Lab sample task';
    let inputBox = page.getByRole('textbox').first();
    if (!(await inputBox.count())) inputBox = page.locator('input:not([type=checkbox]):not([type=radio]), textarea').first();
    if (await inputBox.count()) {
      await inputBox.fill(taskText);
      const addButton = page.getByRole('button', { name: /add|create/i }).first();
      if (await addButton.count()) await addButton.click(); else await inputBox.press('Enter');
      await page.waitForTimeout(300);
      report.checks.addTask = await page.getByText(taskText, { exact: true }).first().isVisible().catch(() => false);
    } else report.checks.addTask = false;

    const checkbox = page.getByRole('checkbox').first();
    if (report.checks.addTask && await checkbox.count()) {
      await checkbox.click();
      report.checks.completeTask = await checkbox.isChecked().catch(() => false);
    } else report.checks.completeTask = false;

    await page.reload({ waitUntil: 'domcontentloaded' });
    const persistedCheckbox = page.getByRole('checkbox').first();
    report.checks.persistenceAfterReload = report.checks.addTask
      && await page.getByText(taskText, { exact: true }).first().isVisible().catch(() => false)
      && await persistedCheckbox.isChecked().catch(() => false);
    // A filter may be a plain button or, in an accessible filter bar, a tab.
    const filterNamed = (name) => page.getByRole('button', { name }).or(page.getByRole('tab', { name })).first();
    const completedFilter = filterNamed(/completed|done/i);
    if (report.checks.completeTask && await completedFilter.count()) {
      await completedFilter.click();
      report.checks.completedFilter = await page.getByText(taskText, { exact: true }).first().isVisible().catch(() => false);
    } else report.checks.completedFilter = false;

    const activeFilter = filterNamed(/active|open/i);
    if (await activeFilter.count()) {
      await activeFilter.click();
      report.checks.activeFilter = !(await page.getByText(taskText, { exact: true }).first().isVisible().catch(() => false));
    } else report.checks.activeFilter = false;

    const allFilter = filterNamed(/^all$/i);
    if (await allFilter.count()) await allFilter.click();
    const task = page.getByText(taskText, { exact: true }).first();
    if (await task.count()) {
      const container = task.locator('xpath=ancestor::*[self::li or self::article or self::div][.//button][1]');
      const remove = container.getByRole('button', { name: /delete|remove/i }).first();
      if (await remove.count()) {
        await remove.click();
        report.checks.deleteTask = !(await page.getByText(taskText, { exact: true }).first().isVisible().catch(() => false));
      } else report.checks.deleteTask = false;
    } else report.checks.deleteTask = false;
    await page.reload({ waitUntil: 'domcontentloaded' });
    report.checks.persistenceAfterDelete = !(await page.getByText(taskText, { exact: true }).first().isVisible().catch(() => false));
    await page.screenshot({ path: path.join(outputDir, 'architect-browser.png'), fullPage: true }).catch(() => {});
    report.errors = [...new Set(report.errors)].slice(0, 30);
    const required = ['pageRendered', 'addTask', 'completeTask', 'persistenceAfterReload', 'completedFilter', 'activeFilter', 'deleteTask', 'persistenceAfterDelete'];
    const passed = required.filter(key => report.checks[key] === true).length;
    const buildGate = report.checks.build?.status === 'PASS' && report.checks.dependencyInstall?.status === 'PASS';
    report.status = passed === required.length && report.errors.length === 0 && buildGate ? 'PASS' : report.checks.pageRendered ? 'PARTIAL' : 'FAIL';
    report.checks.functionalPassCount = passed;
    report.checks.functionalTotal = required.length;
    await context.close();
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
  const json = JSON.stringify(report);
  fs.writeFileSync(path.join(outputDir, 'architect-browser-report.json'), JSON.stringify(report, null, 2));
  console.log('ARCHITECT_BROWSER_REPORT_JSON=' + json);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n## Architect isolated browser test\n\nStatus: **${report.status}**\n\n${JSON.stringify(report.checks, null, 2)}\n`);
}
main().catch(error => {
  report.status = 'FAIL'; report.errors.push(String(error.message || error).slice(0, 300));
  console.log('ARCHITECT_BROWSER_REPORT_JSON=' + JSON.stringify(report));
  process.exitCode = 1;
});
