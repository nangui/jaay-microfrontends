#!/usr/bin/env node
// Git commit-msg guard: max changed lines per commit, unless the message justifies it.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MAX_LINES, countChangedLines, hasOverride, loadGeneratedGlobs } from './diff-size.mjs';

const message = readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => !l.startsWith('#')).join('\n');
const numstat = execFileSync('git', ['diff', '--cached', '--numstat', '--no-renames'], { encoding: 'utf8' });
const globs = loadGeneratedGlobs(fileURLToPath(new URL('./generated-paths.txt', import.meta.url)));
const total = countChangedLines(numstat, globs);

if (total > MAX_LINES && !hasOverride(message)) {
  process.stderr.write(`Commit blocked: ${total} changed lines (max ${MAX_LINES}, generated files excluded).\n` +
    'Split the commit, or add a "Large-Commit-Reason: <why>" line to the message if it is justified.\n');
  process.exit(1);
}
