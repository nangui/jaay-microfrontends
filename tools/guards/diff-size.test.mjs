import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_LINES, countChangedLines, hasOverride, isCommitCommand, loadGeneratedGlobs, decideCommit } from './diff-size.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const globs = loadGeneratedGlobs(join(here, 'generated-paths.txt'));

test('MAX_LINES is 400', () => assert.equal(MAX_LINES, 400));

test('countChangedLines skips lockfiles, generated code and binaries', () => {
  const numstat = '10\t5\tsrc/a.ts\n4000\t0\tpnpm-lock.yaml\n-\t-\tlogo.png\n300\t0\tlib/m.g.dart\n50\t0\tapps/api/generated/client.ts';
  assert.equal(countChangedLines(numstat, globs), 15);
  assert.equal(countChangedLines('', globs), 0);
});

test('hasOverride needs a real reason', () => {
  assert.equal(hasOverride('feat: x\n\nLarge-Commit-Reason: initial flutter create'), true);
  assert.equal(hasOverride('Large-Commit-Reason: ok'), false);
  assert.equal(hasOverride('feat: x'), false);
});

test('isCommitCommand finds commits inside command chains only', () => {
  assert.equal(isCommitCommand('git add . && git commit -m x'), true);
  assert.equal(isCommitCommand('git -C repo commit -m x'), true);
  assert.equal(isCommitCommand('git log --grep commit'), false);
  assert.equal(isCommitCommand('echo "git commit"'), false);
});

test('decideCommit warns the agent before an oversized commit', () => {
  assert.equal(decideCommit('git commit -m x', 450).block, true);
  assert.equal(decideCommit('git commit -m "x\n\nLarge-Commit-Reason: initial scaffold of the API"', 450).block, false);
  assert.equal(decideCommit('git commit -m x', 100).block, false);
  assert.equal(decideCommit('ls', 9999).block, false);
});

function tempRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'guards-size-'));
  execFileSync('git', ['init', '-q', dir]);
  mkdirSync(join(dir, 'tools/guards'), { recursive: true });
  for (const f of ['diff-size.mjs', 'commit-msg.mjs', 'generated-paths.txt']) copyFileSync(join(here, f), join(dir, 'tools/guards', f));
  return dir;
}

function stageLines(dir, n) {
  writeFileSync(join(dir, 'big.txt'), Array.from({ length: n }, (_, i) => `line ${i}`).join('\n') + '\n');
  execFileSync('git', ['add', 'big.txt'], { cwd: dir });
}

function runCommitMsg(dir, message) {
  writeFileSync(join(dir, 'MSG'), message);
  return spawnSync('node', ['tools/guards/commit-msg.mjs', 'MSG'], { cwd: dir, encoding: 'utf8' });
}

test('commit-msg hook enforces the limit on staged content', () => {
  const dir = tempRepo();
  stageLines(dir, 401);
  const blocked = runCommitMsg(dir, 'feat: big');
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /401/);
  assert.equal(runCommitMsg(dir, 'feat: big\n\nLarge-Commit-Reason: generated fixture for the demo').status, 0);
  stageLines(dir, 400);
  assert.equal(runCommitMsg(dir, 'feat: ok').status, 0);
});
