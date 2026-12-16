#!/usr/bin/env node
// Structure and link checks for the handbook. No dependencies: `npm run check`.
//
// 1. Required files exist.
// 2. Every relative link points to a file that exists, and every #anchor
//    matches a heading in the target file (GitHub slugs). Code is ignored.
// 3. Every fenced code block is closed.
// 4. Every chapter in docs/ has: an H1 on the first line, an intro paragraph,
//    a navigation line with the right Previous / Next chapters, a "Contents"
//    list that links every H2 in order, and a final "Checklist" with tasks.
// 5. The README links every chapter.

import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { headings, isExternal, links, scan } from './lib/markdown.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const IGNORED_DIRS = new Set(['node_modules', '.git']);
const REQUIRED_FILES = [
  'README.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'LICENSE',
  '.gitignore',
  '.gitattributes',
  '.editorconfig',
  'package.json',
];
const BACK_LINK = '[Back to the handbook](../README.md#chapters)';

async function findMarkdown(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) out.push(...(await findMarkdown(join(dir, entry.name))));
    } else if (entry.name.toLowerCase().endsWith('.md')) {
      out.push(join(dir, entry.name));
    }
  }
  return out.sort();
}

const problems = [];
const toRel = (file) => relative(root, file).replaceAll('\\', '/');

// 1. Required files
for (const file of REQUIRED_FILES) {
  const info = await stat(join(root, file)).catch(() => null);
  if (!info || !info.isFile()) problems.push(`missing required file: ${file}`);
}

const files = await findMarkdown(root);
const sources = new Map();
for (const file of files) sources.set(file, (await readFile(file, 'utf8')).replace(/\r\n/g, '\n'));

const slugCache = new Map();
async function slugsFor(file) {
  if (!slugCache.has(file)) {
    const source = sources.get(file) ?? (await readFile(file, 'utf8'));
    slugCache.set(file, new Set(headings(source).map((h) => h.slug)));
  }
  return slugCache.get(file);
}

// 2 and 3. Links, anchors and fences
let linkCount = 0;
for (const file of files) {
  const rel = toRel(file);
  if (scan(sources.get(file)).unclosedFence) problems.push(`${rel}: a fenced code block is never closed`);
  for (const link of links(sources.get(file))) {
    if (isExternal(link.target)) continue;
    linkCount += 1;
    const [pathPart, anchor] = link.target.split('#');
    const target = pathPart ? resolve(dirname(file), decodeURIComponent(pathPart)) : file;
    const info = await stat(target).catch(() => null);
    if (!info) {
      problems.push(`${rel}:${link.line}: broken link "${link.target}" (file not found)`);
      continue;
    }
    if (anchor !== undefined && info.isFile() && target.toLowerCase().endsWith('.md')) {
      if (!(await slugsFor(target)).has(decodeURIComponent(anchor).toLowerCase())) {
        problems.push(`${rel}:${link.line}: broken anchor "#${anchor}" in "${link.target}"`);
      }
    }
  }
}

// 4. Chapter structure
const chapters = files.filter((file) => /^docs\/\d{2}-[a-z0-9-]+\.md$/.test(toRel(file)));
if (chapters.length === 0) problems.push('no chapters found in docs/');
const titles = chapters.map((file) => headings(sources.get(file)).find((h) => h.level === 1)?.text ?? '');
const summary = [];

chapters.forEach((file, index) => {
  const rel = toRel(file);
  const source = sources.get(file);
  const { lines, inCode } = scan(source);
  const all = headings(source);
  const fail = (message) => problems.push(`${rel}: ${message}`);

  if (!/^# \S/.test(lines[0])) fail('the first line must be the H1 title');
  if (all.filter((h) => h.level === 1).length !== 1) fail('there must be exactly one H1');

  const firstH2 = all.find((h) => h.level === 2);
  const navIndex = lines.findIndex((line, i) => !inCode[i] && line.startsWith(BACK_LINK));
  const introEnd = navIndex === -1 ? (firstH2 ? firstH2.line - 1 : lines.length) : navIndex;
  const intro = lines.slice(1, introEnd).filter((line) => line.trim());
  if (intro.length === 0 || intro.join(' ').split(/\s+/).length < 25) fail('needs an intro paragraph of at least 25 words before the navigation line');

  // Navigation
  if (navIndex === -1) {
    fail(`missing navigation line starting with ${BACK_LINK}`);
  } else {
    const nav = lines[navIndex];
    const expect = (label, neighbour) => {
      const match = nav.match(new RegExp(`${label}: \\[([^\\]]+)\\]\\(([^)]+)\\)`));
      if (!neighbour) {
        if (match) fail(`navigation must not have "${label}"`);
        return;
      }
      const [file2, title] = neighbour;
      const expected = `${label}: [${title}](${basename(file2)})`;
      if (!match || match[1] !== title || match[2] !== basename(file2)) fail(`navigation should contain "${expected}"`);
    };
    expect('Previous', index > 0 ? [chapters[index - 1], titles[index - 1]] : null);
    expect('Next', index < chapters.length - 1 ? [chapters[index + 1], titles[index + 1]] : null);
  }

  // Contents list must match the H2s in order
  const h2s = all.filter((h) => h.level === 2);
  const contents = h2s.find((h) => h.text === 'Contents');
  if (!contents) {
    fail('missing "## Contents"');
  } else {
    const listed = [];
    for (let i = contents.line; i < lines.length; i += 1) {
      if (inCode[i] || /^#{1,6}\s/.test(lines[i])) break;
      const match = lines[i].match(/^- \[([^\]]+)\]\(#([^)]+)\)\s*$/);
      if (match) listed.push({ text: match[1], slug: match[2] });
    }
    const sections = h2s.filter((h) => h !== contents);
    const got = listed.map((entry) => `${entry.text}#${entry.slug}`).join(' | ');
    const want = sections.map((h) => `${h.text}#${h.slug}`).join(' | ');
    if (got !== want) fail(`"Contents" does not match the H2 sections.\n      listed:   ${got}\n      sections: ${want}`);
  }

  // Checklist last, with tasks
  const last = h2s.at(-1);
  if (!last || last.text !== 'Checklist') {
    fail('the last H2 must be "## Checklist"');
  } else {
    const tasks = lines.slice(last.line).filter((line) => /^- \[ \] \S/.test(line));
    if (tasks.length < 3) fail('the checklist needs at least 3 "- [ ]" items');
  }

  const blocks = lines.filter((line, i) => inCode[i] && /^\s*(```|~~~)\S/.test(line)).length;
  summary.push([rel, h2s.length - 2, blocks, lines.length]);
});

// 5. README links every chapter
const readme = sources.get(join(root, 'README.md')) ?? '';
for (const file of chapters) {
  const rel = toRel(file);
  if (!readme.includes(`](${rel})`)) problems.push(`README.md does not link to ${rel}`);
}

console.log('Chapters (sections, code blocks, lines):');
for (const [rel, sections, blocks, count] of summary) {
  console.log(`  ${String(sections).padStart(3)} ${String(blocks).padStart(4)} ${String(count).padStart(5)}  ${rel}`);
}
console.log(`\nChecked ${files.length} Markdown files and ${linkCount} relative links.`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.log(`  - ${problem}`);
  process.exit(1);
}
console.log('All links resolve, required files exist and every chapter is complete.');
