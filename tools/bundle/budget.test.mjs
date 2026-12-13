import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from './budget.mjs';
import { APPS } from './report.mjs';

const app = (files) => ({
  app: 'demo',
  files: files.map(([file, gzip]) => ({ file, raw: gzip * 3, gzip, brotli: gzip })),
  total: { raw: 0, gzip: files.reduce((s, [, g]) => s + g, 0), brotli: 0 },
});
const budget = { demo: { total: 300, files: { 'vue.*.js': 200, '_nuxt/*.js': 60 } } };

test('check passes when every total and file is within budget', () => {
  const r = check([app([['vue.abc.js', 200], ['_nuxt/a.js', 50], ['_nuxt/b.js', 40]])], budget);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.rows.map((x) => [x.key, x.measured, x.budget]), [
    ['total', 290, 300],
    ['vue.*.js', 200, 200],
    ['_nuxt/*.js', 50, 60],
  ]);
});

test('check reports a total over budget', () => {
  const r = check([app([['vue.abc.js', 200], ['_nuxt/a.js', 55], ['_nuxt/b.js', 55]])], budget);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /demo total: 310 B gzip > budget 300 B/);
});

test('check reports the largest file matching a pattern', () => {
  const r = check([app([['vue.abc.js', 150], ['_nuxt/a.js', 20], ['_nuxt/big.js', 70]])], budget);
  assert.deepEqual(r.errors, ['demo _nuxt/*.js (_nuxt/big.js): 70 B gzip > budget 60 B']);
});

test('check fails loudly when a pattern matches no file or an app is missing', () => {
  const r = check([app([['vendor.js', 10]])], { ...budget, other: { total: 1, files: {} } });
  assert.deepEqual(r.errors, [
    'demo vue.*.js: no file matches; update tools/bundle/budget.json',
    'demo _nuxt/*.js: no file matches; update tools/bundle/budget.json',
    'other: app not measured',
  ]);
});

const repo = fileURLToPath(new URL('../..', import.meta.url));
const built = APPS.every(({ dir }) => existsSync(join(repo, dir)));
const cli = (root) => spawnSync(process.execPath, [join(repo, 'tools/bundle/budget.mjs'), '--root', root], { encoding: 'utf8' });

test('bundle:budget fails when a built file is inflated by hand', { skip: !built && 'run pnpm build:web first' }, () => {
  const root = mkdtempSync(join(tmpdir(), 'budget-'));
  for (const { dir } of APPS) cpSync(join(repo, dir), join(root, dir), { recursive: true });
  const ok = cli(root);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);

  const dir = join(root, 'apps/web-modules/dist');
  const page = readdirSync(dir).find((f) => f.startsWith('ModulesPage-'));
  appendFileSync(join(dir, page), randomBytes(16 * 1024).toString('base64'));
  const ko = cli(root);
  assert.equal(ko.status, 1);
  assert.match(ko.stderr, /web-modules ModulesPage-\*\.js .* > budget/);
  assert.match(ko.stderr, /web-modules total: .* > budget/);
});
