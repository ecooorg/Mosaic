#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderCanonicalPropertyCardsHtml } from '../server/immogr/canonical-registry.ts';

const root = process.cwd();
const registryPath = join(root, 'data/immogr/registry/properties.jsonl');
const registryText = readFileSync(registryPath, 'utf8');
const properties = registryText.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
const compactHtml = renderCanonicalPropertyCardsHtml(properties);
writeFileSync(join(root, 'data/immogr-properties-compact.html'), compactHtml);
console.log('Exported ' + properties.length + ' cards from the canonical registry to the single compact HTML view.');
