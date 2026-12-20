/**
 * Copy lint.
 *  1. Forbidden legacy phrases (TZ A-05, T14) — always fail.
 *  2. UI copy rules (P60): visible text must not contain internal jargon and must stay short.
 *     Existing violations are recorded as DEBT per file. A file may have fewer than its debt,
 *     never more: new violations fail the check. Never raise a number; fix the text instead.
 *
 * Visible text = JSX text and quoted strings that contain a space (class names, ids, paths excluded).
 * Run `node scripts/lint-copy.mjs --print-debt` to see the current counts.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.env.LINT_COPY_ROOT || 'src');
const PRINT_DEBT = process.argv.includes('--print-debt');

const LANGUAGE_ALLOWLIST = new Set([
  'server/intentFlags.ts', 'server/webSearch.ts', 'server/queryFidelity.ts', 'src/support.ts', 'src/libraryExport.ts',
  'src/numberValidator.ts', 'server/conversationMode.ts', 'server/turnFocus.ts',
  'server/documents.ts', 'src/ui.ts', 'server.ts', 'server/documentSpec.ts', 'server/expertStages.ts', 'server/codeExecutor.ts',
  'server/reasoningState.ts', 'server/appBuilderIr.ts', 'server/epistemicVerifier.ts',
  'server/keepAlive.ts', 'src/projectAppBuilder.ts', 'src/ExpertStepScreens.tsx',
  // P126: Russian explicit-search trigger patterns (user-language detection, same class as intentFlags/webSearch).
  'server/simpleDirectConversation.ts',
  'scripts/evidence-collect.mjs',
  'docs/USER_VALUE_EVALUATION.md', 'docs/BiForge-AUDIT-REPORT-P124-9.md',
  'CHANGELOG.md',
  'scripts/golden-tasks.json',
  // P127: eval instrument — multilingual dev questions + abstention fixtures (RU/DE/FR)
  'config/eval-questions.json',
  'config/product-lab-scenarios.json',
  'scripts/product-lab-features.mjs',
  'scripts/chat-regression.mjs',
  'src/immogr/english-notes.ts',
  'scripts/baseline-eval.mjs',
  'docs/EXPERIMENTS.md',
  // ImmoGR Russian-language API messages, locality label and user-facing review labels.
  'server/immogr/index.ts', 'server/immogr/locality-archive.ts', 'server/immogr/canonical-registry.ts',
  'src/ImmoGR.tsx', 'src/immogr/property-display-model.ts',
  // Historical benchmark labels intentionally preserve source-language names and descriptions.
  'config/immogr/tschiertschen-benchmark-targets.json',
]);
const REPO_SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'dist-server', 'artifacts', 'coverage', 'archive', 'ARCHIVE', 'private-data']);
function walkRepo(dir = '.', out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (REPO_SKIP_DIRS.has(name) && dir === '.') continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      if (!REPO_SKIP_DIRS.has(name)) walkRepo(full, out);
    } else if (/\.(ts|tsx|js|mjs|md|json|yml|yaml)$/.test(name)) out.push(full.split(path.sep).join('/'));
  }
  return out;
}

const FORBIDDEN = [
  /calculateOptionScore/,
  /Weighted Score Index/,
  /sensitivitySliders/,
  /costOfInactionAnnual/,
  /Recalculate scenarios/,
  /Anti-hallucination radar/,
  /Critical for forecast/,
  /probability calculation/,
];

// Words that describe how the system works inside. People should never have to read them.
const JARGON = {
  'kill criteria': /kill criteri/i,
  'locked card': /locked card/i,
  fingerprint: /fingerprint/i,
  waive: /\bwaiv/i,
  'hand-off': /hand-?off/i,
  gates: /\bgates?\b/i,
  scaffold: /scaffold/i,
  passport: /passport/i,
  'developer data': /developer data/i,
  'raw JSON': /raw json/i,
  model_patch: /model_patch/i,
};
const MAX_WORDS = 24; // hard ceiling for one visible string; the target for hints is 12 (see AGENTS.md)
const SKIP_FILES = new Set(['demo-coffee.ts', 'decision.ts']);
const NON_TEXT_ATTR = /(className|data-testid|href|src|type|key|role|htmlFor|name|id|style|target|rel|autoComplete|inputMode|accept|from|import)\s*=?\s*$/;

// Allowed existing violations: { 'path relative to src': { rule: count } }. Only ever decrease.
const DEBT = {};  // P70: all recorded violations are fixed. Do not add entries; fix the text.

export function visibleTexts(src) {
  const out = [];
  for (const m of src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) {
    const t = m[1].replace(/\s+/g, ' ').trim();
    if (/=>|;|\/\/|\)\s*\{/.test(t)) continue; // code, not text
    if (/(?:htmlLink|htmlEscape)\s*\(/.test(t)) continue; // HTML template expression, not visible copy
    out.push(t);
  }
  for (const m of src.matchAll(/(?<![\w$])(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/g)) {
    const pre = src.slice(Math.max(0, m.index - 14), m.index);
    if (NON_TEXT_ATTR.test(pre)) continue;
    const s = m[1] ?? m[2];
    // Ignore fragments of HTML string-concatenation expressions; they are code, not visible copy.
    if (s && /(?:htmlLink|htmlEscape)\s*\(/.test(s)) continue;
    if (s && s.includes(' ') && /[A-Za-z]{3}/.test(s)) out.push(s);
  }
  return out;
}

export function scanFile(src) {
  const found = {}; // rule -> [strings]
  for (const t of visibleTexts(src)) {
    for (const [name, re] of Object.entries(JARGON)) if (re.test(t)) (found[name] ||= []).push(t);
    if (t.split(/\s+/).length > MAX_WORDS) (found.long ||= []).push(t);
  }
  return found;
}

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, files);
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) files.push(p);
  }
  return files;
}

let failed = false;
const measured = {};
for (const p of walk(ROOT)) {
  const rel = path.relative(ROOT, p).split(path.sep).join('/');
  const text = fs.readFileSync(p, 'utf8');
  for (const re of FORBIDDEN) {
    if (re.test(text)) { console.error(`FORBIDDEN ${re} in ${p}`); failed = true; }
  }
  if (SKIP_FILES.has(path.basename(p)) || !/\.(ts|tsx)$/.test(p)) continue;
  const found = scanFile(text);
  for (const [rule, list] of Object.entries(found)) {
    (measured[rel] ||= {})[rule] = list.length;
    const allowed = DEBT[rel]?.[rule] ?? 0;
    if (!PRINT_DEBT && list.length > allowed) {
      failed = true;
      const what = rule === 'long' ? `text longer than ${MAX_WORDS} words` : `internal term "${rule}" in visible text`;
      console.error(`COPY ${rel}: ${list.length} × ${what} (allowed ${allowed}). Shorten or reword; do not raise the allowance.`);
      for (const t of list.slice(0, 5)) console.error(`  · ${t.length > 120 ? t.slice(0, 117) + '…' : t}`);
    }
  }
}
// Repository language policy: maintained copy/docs/scripts are English by default.
// User-language fixtures and bilingual parsing/response modules are explicitly allowlisted.
// Historical diagnostic reports may contain source-language listing excerpts.
for (const rel of walkRepo()) {
  if (rel.startsWith('tests/') || rel.startsWith('data/') || LANGUAGE_ALLOWLIST.has(rel)) continue;
  const text = fs.readFileSync(rel, 'utf8');
  if (/[\u0400-\u04FF]/.test(text)) {
    console.error(`LANGUAGE ${rel}: Cyrillic is not allowed outside the user-language allowlist.`);
    failed = true;
  }
}

if (PRINT_DEBT) {
  console.log(JSON.stringify(measured, null, 2));
  process.exit(0);
}
for (const [rel, rules] of Object.entries(DEBT)) {
  for (const [rule, n] of Object.entries(rules)) {
    const now = measured[rel]?.[rule] ?? 0;
    if (now < n) console.log(`lint:copy note: ${rel} "${rule}" is now ${now} (allowance ${n}); lower the allowance.`);
  }
}
if (failed) {
  console.error('lint:copy failed');
  process.exit(1);
}
console.log('lint:copy OK');
