import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sizes, collect, toMarkdown } from './report.mjs';

test('sizes gives raw, gzip and brotli bytes', () => {
  const s = sizes(Buffer.from('const a = 1;\n'.repeat(200)));
  assert.equal(s.raw, 2600);
  assert.ok(s.gzip > 0 && s.gzip < s.raw);
  assert.ok(s.brotli > 0 && s.brotli < s.raw);
});

test('collect keeps .js and .css files, recursively, and totals them', () => {
  const root = mkdtempSync(join(tmpdir(), 'bundle-'));
  mkdirSync(join(root, '_nuxt'));
  writeFileSync(join(root, '_nuxt', 'a.js'), 'x'.repeat(10));
  writeFileSync(join(root, 'b.css'), 'y'.repeat(5));
  writeFileSync(join(root, 'a.js.map'), '{}');
  writeFileSync(join(root, 'index.html'), '<html>');
  const app = collect('demo', root);
  assert.deepEqual(app.files.map((f) => f.file), ['_nuxt/a.js', 'b.css']);
  assert.equal(app.total.raw, 15);
  assert.equal(app.total.gzip, app.files[0].gzip + app.files[1].gzip);
});

test('toMarkdown prints one row per file and a total row per app', () => {
  const md = toMarkdown([{ app: 'demo', files: [{ file: 'a.js', raw: 2048, gzip: 1024, brotli: 512 }], total: { raw: 2048, gzip: 1024, brotli: 512 } }]);
  assert.match(md, /\| demo \| a\.js \| 2\.0 \| 1\.0 \| 0\.5 \|/);
  assert.match(md, /\| demo \| \*\*total\*\* \| 2\.0 \| 1\.0 \| 0\.5 \|/);
});
