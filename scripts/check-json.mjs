#!/usr/bin/env node
// Checks every fenced ```json block in README.md and docs/.
//
// 1. The block must parse as JSON.
// 2. block.json samples must use apiVersion 3, a namespaced name, a title,
//    a textdomain, valid attribute types and "file:./" asset paths.
// 3. theme.json samples (and style variations) must use version 3, presets
//    need a slug, a name and a value, and styles may only reference presets
//    that the file defines.

import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeBlocks } from './lib/markdown.mjs';
import { checkJsonSample } from './lib/json-rules.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

const docs = (await readdir(join(root, 'docs')))
  .filter((name) => name.endsWith('.md'))
  .sort()
  .map((name) => join(root, 'docs', name));

const counts = {};
const problems = [];
for (const file of [join(root, 'README.md'), ...docs]) {
  const rel = relative(root, file).replaceAll('\\', '/');
  const source = await readFile(file, 'utf8').catch(() => '');
  for (const block of codeBlocks(source)) {
    if (block.lang !== 'json') continue;
    const { kind, problems: found } = checkJsonSample(block.code);
    counts[kind] = (counts[kind] ?? 0) + 1;
    for (const problem of found) problems.push(`${rel}:${block.line}: ${kind}: ${problem}`);
  }
}

const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
const breakdown = Object.entries(counts)
  .map(([kind, n]) => `${n} ${kind}`)
  .join(', ');
console.log(`Checked ${total} JSON code blocks (${breakdown || 'none'}).`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.log(`  - ${problem}`);
  process.exit(1);
}
console.log('Every JSON code block parses and follows the block.json and theme.json rules.');
