#!/usr/bin/env node
// Git pre-commit guard: checks the staged content (the index), not the working tree.
import { execFileSync } from 'node:child_process';
import { findSecret, isSecretFile, addedLinesFromDiff } from './secrets.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const problems = [];

for (const file of git('diff', '--cached', '--name-only', '--diff-filter=ACMR').split('\n').filter(Boolean)) {
  if (isSecretFile(file)) problems.push(`${file}: local env file must never be committed`);
}

for (const { file, lines } of addedLinesFromDiff(git('diff', '--cached', '-U0', '--no-color', '--no-ext-diff'))) {
  if (isSecretFile(file)) continue;
  const name = findSecret(lines.join('\n'));
  if (name) problems.push(`${file}: ${name}`);
}

if (problems.length) {
  process.stderr.write(`Commit blocked by the secret guard:\n${problems.map((p) => `  - ${p}`).join('\n')}\n` +
    'Move real secrets to .env.local. For a fake test value, add "guard:allow-secret" on the same line.\n');
  process.exit(1);
}
