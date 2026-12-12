#!/usr/bin/env node
// PreToolUse hook shared by Claude Code and Codex. Reads the hook JSON on stdin.
// Exit 2 with the reason on stderr blocks the tool call (both agents).
// Fast feedback only: real enforcement is the git hooks and CI.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findSecret, isSecretFile, addedLinesFromPatch } from './secrets.mjs';
import { decideCommit, isCommitCommand, countChangedLines, loadGeneratedGlobs } from './diff-size.mjs';

const FILE_TOOLS = new Set(['Write', 'Edit', 'NotebookEdit']);
const PATH_KEYS = new Set(['file_path', 'notebook_path']);
const pass = { block: false };
const block = (reason) => ({ block: true, reason });

const asText = (value) => (Array.isArray(value) ? value.join('\n') : typeof value === 'string' ? value : '');

function secretReason(where, name) {
  return `Blocked: ${name} detected in ${where}. Secrets go only in .env.local, written by the owner. ` +
    'If this is a fake value for a test, add "guard:allow-secret" on the same line.';
}

/** Decide whether a tool call must be blocked. Pure: no I/O. `ctx.stagedLines` comes from git. */
export function decide(input, ctx = {}) {
  const tool = input?.tool_name;
  const args = input?.tool_input ?? {};

  if (FILE_TOOLS.has(tool)) {
    const path = args.file_path ?? args.notebook_path;
    if (isSecretFile(path)) return pass;
    for (const [key, value] of Object.entries(args)) {
      if (PATH_KEYS.has(key)) continue;
      const name = findSecret(asText(value));
      if (name) return block(secretReason(path ?? 'the file', name));
    }
    return pass;
  }

  if (tool === 'Bash') {
    const name = findSecret(asText(args.command));
    if (name) return block(secretReason('the shell command', name));
    return ctx.stagedLines === undefined ? pass : decideCommit(asText(args.command), ctx.stagedLines);
  }

  if (tool === 'apply_patch') {
    const files = addedLinesFromPatch(asText(args.command));
    if (!files) return block('Blocked: unrecognised apply_patch format; the secret guard cannot check it.');
    for (const { file, lines } of files) {
      if (isSecretFile(file)) continue;
      const name = findSecret(lines.join('\n'));
      if (name) return block(secretReason(file, name));
    }
    return pass;
  }

  return pass;
}

/** Staged line count, only for `git commit` commands; undefined when unknown. */
function commitContext(input) {
  const command = asText(input?.tool_input?.command);
  if (input?.tool_name !== 'Bash' || !isCommitCommand(command)) return {};
  try {
    const numstat = execFileSync('git', ['diff', '--cached', '--numstat', '--no-renames'], { cwd: input.cwd, encoding: 'utf8' });
    const globs = loadGeneratedGlobs(fileURLToPath(new URL('./generated-paths.txt', import.meta.url)));
    return { stagedLines: countChangedLines(numstat, globs) };
  } catch {
    return {}; // git unavailable here: the commit-msg hook still enforces the limit
  }
}

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    process.stderr.write('Blocked: the guard hook could not read its JSON input.\n');
    process.exit(2);
  }
  const result = decide(input, commitContext(input));
  if (result.block) {
    process.stderr.write(result.reason + '\n');
    process.exit(2);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
