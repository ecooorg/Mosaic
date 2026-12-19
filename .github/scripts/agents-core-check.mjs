#!/usr/bin/env node
/**
 * Checks that AGENTS.md carries the unchanged Shared Core and the required structure.
 * Dependency-free; the same file is used in every ecooorg repository.
 * The Core may be changed only with the Owner's explicit approval (Core C1). After an approved change,
 * update CORE_VERSION and CORE_SHA256 in this file in every repository in the same delivery.
 * The hash covers the text from the BEGIN marker line to the END marker line, LF line endings.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const CORE_VERSION = 'v4';
const CORE_SHA256 = 'd1fcf58a9e9ccded444e48f201b22bc0b5aba92abf50f2242cd4c92d0ec53eb3';

const file = process.argv[2] || 'AGENTS.md';
const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const problems = [];

const begin = `<!-- BEGIN SHARED CORE ${CORE_VERSION} -->`;
const end = `<!-- END SHARED CORE ${CORE_VERSION} -->`;
const b = text.indexOf(begin);
const e = text.indexOf(end);
if (b < 0 || e < 0 || e < b) {
  problems.push(`missing or misordered markers ${begin} ... ${end}`);
} else {
  const block = text.slice(b, e + end.length) + '\n';
  const sha = createHash('sha256').update(block).digest('hex');
  if (sha !== CORE_SHA256) problems.push(`Shared Core differs from the canonical ${CORE_VERSION} (sha256 ${sha}, expected ${CORE_SHA256})`);
  if (text.split(begin).length !== 2) problems.push('Shared Core appears more than once');
}
if (!/^# AGENTS\.md — /m.test(text.split('\n')[0] || '')) problems.push('first line must be "# AGENTS.md — <repository>"');
if (!/Rule 0 \(binding\)/.test(text)) problems.push('Rule 0 header is missing');
if (b >= 0 && !/^## Project rules\b/m.test(text.slice(e))) problems.push('"## Project rules" section must follow the Shared Core');
if (b >= 0 && !/^\*\*Start here\.\*\*/m.test(text.slice(0, b))) problems.push('"Start here" paragraph must precede the Shared Core');

if (problems.length) {
  console.error(`${file}: ${problems.length} problem(s)`);
  for (const p of problems) console.error(` - ${p}`);
  process.exit(1);
}
console.log(`${file}: Shared Core ${CORE_VERSION} intact`);
