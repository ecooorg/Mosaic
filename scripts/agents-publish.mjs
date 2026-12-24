#!/usr/bin/env node
/**
 * AGENTS.md of Mosaic and Mosaic-data are generated: config/agents/projects/<repo>.header.md + config/agents/core.md (Shared Core,
 * one copy) + config/agents/projects/<repo>.md. Also copies the Shared Core check to Mosaic-data.
 *   node scripts/agents-publish.mjs                  write ./AGENTS.md
 *   node scripts/agents-publish.mjs --check          fail if ./AGENTS.md differs from the sources
 *   node scripts/agents-publish.mjs --data <folder>  write the Mosaic-data files into its checkout
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

export function render(repo) {
  return read(`config/agents/projects/${repo}.header.md`) + read('config/agents/core.md') + read(`config/agents/projects/${repo}.md`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, target] = process.argv.slice(2);
  if (mode === '--check') {
    if (read('AGENTS.md') !== render('Mosaic')) {
      console.error('AGENTS.md differs from config/agents/; edit the sources and run: node scripts/agents-publish.mjs');
      process.exit(1);
    }
    console.log('AGENTS.md matches config/agents/');
  } else if (mode === '--data' && target) {
    const check = '.github/scripts/agents-core-check.mjs';
    mkdirSync(join(target, dirname(check)), { recursive: true });
    writeFileSync(join(target, check), read(check));
    writeFileSync(join(target, 'AGENTS.md'), render('Mosaic-data'));
    console.log(`Mosaic-data AGENTS.md written to ${target}`);
  } else if (!mode) {
    writeFileSync(join(root, 'AGENTS.md'), render('Mosaic'));
    console.log('AGENTS.md written');
  } else {
    console.error('Usage: node scripts/agents-publish.mjs [--check | --data <Mosaic-data checkout>]');
    process.exit(2);
  }
}
