#!/usr/bin/env node
// CI guard: re-runs the secret and size checks on every pushed commit, so a bypassed local hook is still caught.
// Usage: node tools/guards/ci.mjs <before-sha|empty> <after-sha>
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MAX_LINES, countChangedLines, hasOverride, loadGeneratedGlobs } from './diff-size.mjs';
import { addedLinesFromDiff, findSecret, isSecretFile } from './secrets.mjs';

/** Problems found in one commit: oversized diff without a reason, committed env file, secret in added lines. */
export function checkCommit({ message, numstat, files, added }, globs) {
  const problems = [];
  const total = countChangedLines(numstat, globs);
  if (total > MAX_LINES && !hasOverride(message)) problems.push(`${total} changed lines (max ${MAX_LINES}) without Large-Commit-Reason`);
  for (const file of files) if (isSecretFile(file)) problems.push(`${file}: local env file committed`);
  for (const { file, lines } of added) {
    if (isSecretFile(file)) continue;
    const name = findSecret(lines.join('\n'));
    if (name) problems.push(`${file}: ${name}`);
  }
  return problems;
}

// Last commit made before the guards existed: older commits are covered by gitleaks only.
export const GUARDS_BASELINE = '175d1dc';

/**
 * git rev-list arguments: the pushed or pull-request range, or everything after the baseline when
 * the branch is new. The baseline and what precedes it are always left out, even when the range
 * starts before it (a pull request into a main that predates the guards).
 */
export function commitRange(before, after, baseline = GUARDS_BASELINE) {
  if (before && !/^0+$/.test(before)) return baseline ? [`${before}..${after}`, `^${baseline}`] : [`${before}..${after}`];
  return baseline ? [`${baseline}..${after}`] : [after];
}

function main([before, after, baseline]) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const globs = loadGeneratedGlobs(fileURLToPath(new URL('./generated-paths.txt', import.meta.url)));
  const shas = git('rev-list', '--reverse', '--no-merges', ...commitRange(before, after, baseline ?? GUARDS_BASELINE)).split('\n').filter(Boolean);
  let failed = 0;
  for (const sha of shas) {
    const show = (...a) => git('show', '--format=', '--no-renames', ...a, sha);
    const problems = checkCommit({
      message: git('show', '-s', '--format=%B', sha),
      numstat: show('--numstat'),
      files: show('--name-only', '--diff-filter=ACMR').split('\n').filter(Boolean),
      added: addedLinesFromDiff(show('-U0', '--no-color', '--no-ext-diff')),
    }, globs);
    if (problems.length) {
      failed++;
      process.stderr.write(`${sha.slice(0, 7)} ${git('show', '-s', '--format=%s', sha).trim()}\n${problems.map((p) => `  - ${p}`).join('\n')}\n`);
    }
  }
  process.stdout.write(`Checked ${shas.length} commit(s), ${failed} with problems.\n`);
  if (failed) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
