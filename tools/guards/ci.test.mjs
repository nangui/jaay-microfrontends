import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GUARDS_BASELINE, checkCommit, commitRange } from './ci.mjs';
import { loadGeneratedGlobs } from './diff-size.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const globs = loadGeneratedGlobs(join(here, 'generated-paths.txt'));
const big = (n) => `${n}\t0\tsrc/a.ts`;

test('checkCommit accepts a small clean commit', () => {
  const r = checkCommit({ message: 'feat: x', numstat: big(10), files: ['src/a.ts'], added: [{ file: 'src/a.ts', lines: ['const a = 1;'] }] }, globs);
  assert.deepEqual(r, []);
});

test('checkCommit flags an oversized commit unless the message justifies it', () => {
  const c = { message: 'feat: x', numstat: big(401), files: ['src/a.ts'], added: [] };
  assert.match(checkCommit(c, globs).join(), /401 changed lines/);
  assert.deepEqual(checkCommit({ ...c, message: 'feat: x\n\nLarge-Commit-Reason: generated native project' }, globs), []);
});

test('checkCommit flags secrets and committed env files', () => {
  const token = 'polar_' + 'a'.repeat(30);
  const r = checkCommit({ message: 'x', numstat: big(1), files: ['.env.local', 'a.ts'], added: [{ file: 'a.ts', lines: [token] }] }, globs);
  assert.equal(r.length, 2);
  assert.match(r.join(), /\.env\.local/);
  assert.match(r.join(), /polar-token/);
});

test('commitRange uses before..after, or the commits after the baseline for a new branch', () => {
  // A pull request's base can be older than the baseline (main before the guards): never re-check it.
  assert.deepEqual(commitRange('abc', 'def'), ['abc..def', `^${GUARDS_BASELINE}`]);
  assert.deepEqual(commitRange('0'.repeat(40), 'def'), [`${GUARDS_BASELINE}..def`]);
  assert.deepEqual(commitRange('', 'def', ''), ['def']);
});

test('ci.mjs exits 1 on a bad commit in a real repo and 0 on a clean one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-guard-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 't');
  writeFileSync(join(dir, 'a.txt'), 'hello\n');
  git('add', '.');
  git('commit', '-q', '-m', 'clean');
  const ok = spawnSync('node', [join(here, 'ci.mjs'), '', 'HEAD', ''], { cwd: dir, encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  writeFileSync(join(dir, 'b.txt'), 'x\n'.repeat(450));
  git('add', '.');
  git('commit', '-q', '-m', 'too big');
  const bad = spawnSync('node', [join(here, 'ci.mjs'), '', 'HEAD', ''], { cwd: dir, encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /too big|450 changed lines/);
});
