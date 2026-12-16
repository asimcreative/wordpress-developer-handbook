import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codeBlocks, headings, isExternal, links, scan, slugify } from '../scripts/lib/markdown.mjs';

test('slugify follows GitHub heading slugs', () => {
  assert.equal(slugify('Anatomy of block.json'), 'anatomy-of-blockjson');
  assert.equal(slugify('Debugging constants in wp-config.php'), 'debugging-constants-in-wp-configphp');
  assert.equal(slugify('Changing the main query with pre_get_posts'), 'changing-the-main-query-with-pre_get_posts');
  assert.equal(slugify('Activation, deactivation and uninstall'), 'activation-deactivation-and-uninstall');
});

test('headings strip inline code and number duplicate slugs', () => {
  const md = ['# Title', '## Use `register_block_type`', '## Notes', '## Notes', '```', '## Not a heading', '```'].join('\n');
  const result = headings(md);
  assert.deepEqual(
    result.map((h) => [h.level, h.slug]),
    [
      [1, 'title'],
      [2, 'use-register_block_type'],
      [2, 'notes'],
      [2, 'notes-1'],
    ],
  );
});

test('scan reports unclosed fences and blanks code lines', () => {
  const closed = scan('text\n```php\n[link](x.md)\n```\n');
  assert.equal(closed.unclosedFence, false);
  assert.equal(closed.prose[2], '');
  assert.equal(scan('```json\n{}\n').unclosedFence, true);
});

test('links ignore code and inline code', () => {
  const md = 'See [one](a.md#x) and `[two](b.md)`.\n```\n[three](c.md)\n```\n![img](i.png)';
  const found = links(md).map((link) => link.target);
  assert.deepEqual(found, ['a.md#x', 'i.png']);
});

test('isExternal detects schemes and protocol-relative URLs', () => {
  assert.equal(isExternal('https://developer.wordpress.org'), true);
  assert.equal(isExternal('mailto:hello@example.com'), true);
  assert.equal(isExternal('//cdn.example.com/x.js'), true);
  assert.equal(isExternal('docs/01-development-environment-and-plugin-structure.md'), false);
  assert.equal(isExternal('#contents'), false);
});

test('codeBlocks returns language, code and opening line', () => {
  const md = 'intro\n\n```json\n{ "a": 1 }\n```\n\n```php\n<?php echo 1;\n```';
  assert.deepEqual(codeBlocks(md), [
    { lang: 'json', code: '{ "a": 1 }', line: 3 },
    { lang: 'php', code: '<?php echo 1;', line: 7 },
  ]);
});
