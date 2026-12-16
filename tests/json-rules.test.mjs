import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBlockJson, checkJsonSample, checkThemeJson, kindOf } from '../scripts/lib/json-rules.mjs';

const validBlock = {
  $schema: 'https://schemas.wp.org/trunk/block.json',
  apiVersion: 3,
  name: 'acme/event-details',
  title: 'Event Details',
  textdomain: 'acme-events',
  attributes: { showSeats: { type: 'boolean', default: true } },
  editorScript: 'file:./index.js',
  render: 'file:./render.php',
};

const validTheme = {
  version: 3,
  settings: {
    color: { palette: [{ slug: 'primary', name: 'Primary', color: '#01411c' }] },
    spacing: { spacingSizes: [{ slug: '40', name: 'Medium', size: '1rem' }] },
  },
  styles: {
    color: { text: 'var(--wp--preset--color--primary)' },
    spacing: { blockGap: 'var(--wp--preset--spacing--40)' },
  },
};

test('kindOf recognises block.json, theme.json and wp-env files', () => {
  assert.equal(kindOf(validBlock), 'block.json');
  assert.equal(kindOf(validTheme), 'theme.json');
  assert.equal(kindOf({ core: 'WordPress/WordPress#6.8', plugins: ['.'] }), 'wp-env');
  assert.equal(kindOf([1, 2]), 'other');
});

test('a valid block.json has no problems', () => {
  assert.deepEqual(checkBlockJson(validBlock), []);
});

test('block.json rules catch old apiVersion, bad names and asset paths', () => {
  const problems = checkBlockJson({
    ...validBlock,
    apiVersion: 2,
    name: 'EventDetails',
    editorScript: 'file:index.js',
    attributes: { count: { type: 'int' } },
  });
  assert.equal(problems.length, 4);
  assert.match(problems.join('\n'), /apiVersion must be 3/);
  assert.match(problems.join('\n'), /namespace\/block-name/);
  assert.match(problems.join('\n'), /file:\.\//);
  assert.match(problems.join('\n'), /invalid type/);
});

test('interactive blocks need a viewScriptModule', () => {
  const problems = checkBlockJson({ ...validBlock, supports: { interactivity: true } });
  assert.deepEqual(problems, ['blocks with supports.interactivity need a viewScriptModule']);
});

test('a valid theme.json has no problems', () => {
  assert.deepEqual(checkThemeJson(validTheme), []);
});

test('theme.json rules catch old versions, duplicate slugs and undefined presets', () => {
  const problems = checkThemeJson({
    version: 2,
    settings: {
      color: {
        palette: [
          { slug: 'primary', name: 'Primary', color: '#01411c' },
          { slug: 'primary', name: 'Again', color: '#12345' },
        ],
      },
    },
    styles: { color: { background: 'var(--wp--preset--color--base)' } },
  });
  const text = problems.join('\n');
  assert.match(text, /version must be 3/);
  assert.match(text, /repeats the slug "primary"/);
  assert.match(text, /invalid hex value #12345/);
  assert.match(text, /undefined color preset "base"/);
});

test('style variations may reference presets from the parent theme', () => {
  const variation = {
    version: 3,
    title: 'Dark section',
    blockTypes: ['core/group'],
    styles: { color: { background: 'var(--wp--preset--color--contrast)' } },
  };
  assert.deepEqual(checkThemeJson(variation), []);
});

test('checkJsonSample reports invalid JSON', () => {
  const result = checkJsonSample('{ "apiVersion": 3, }');
  assert.equal(result.kind, 'invalid');
  assert.match(result.problems[0], /invalid JSON/);
});
