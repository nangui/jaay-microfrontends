// Commit size guard shared by the commit-msg git hook, agent hooks and CI. No dependencies.
import { readFileSync } from 'node:fs';

export const MAX_LINES = 400;

const OVERRIDE = /(^|[\s"'])Large-Commit-Reason: \S.{9,}/m;

/** Converts a simple glob (`**`, `*`, `?`) to an anchored RegExp. */
function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i += 1; }
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

/** Reads the committed list of generated-path globs (one per line, # for comments). */
export function loadGeneratedGlobs(file) {
  return readFileSync(file, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

/** Added + deleted lines from `git diff --numstat`, excluding generated paths and binaries. */
export function countChangedLines(numstat, globs) {
  const res = globs.map(globToRegExp);
  let total = 0;
  for (const line of numstat.split('\n')) {
    const [added, deleted, path] = line.split('\t');
    if (!path || added === '-') continue;
    if (res.some((re) => re.test(path))) continue;
    total += Number(added) + Number(deleted);
  }
  return total;
}

/** True when the commit message carries a justified `Large-Commit-Reason:` line. */
export function hasOverride(message) {
  return OVERRIDE.test(message ?? '');
}

/** True when a shell command chain runs `git commit` (with optional -C/-c options). */
export function isCommitCommand(cmd) {
  for (const segment of (cmd ?? '').split(/&&|\|\||[;|\n]/)) {
    const tokens = segment.trim().split(/\s+/).filter((t) => !/^\w+=/.test(t));
    if (tokens[0] !== 'git') continue;
    let i = 1;
    while (tokens[i] === '-C' || tokens[i] === '-c') i += 2;
    if (tokens[i] === 'commit') return true;
  }
  return false;
}

/** Early feedback for agents: block an oversized `git commit` before it runs. Pure. */
export function decideCommit(command, stagedLines) {
  if (!isCommitCommand(command) || stagedLines <= MAX_LINES || hasOverride(command)) return { block: false };
  return {
    block: true,
    reason: `Blocked: ${stagedLines} changed lines staged (max ${MAX_LINES}, generated files excluded). ` +
      'Split the commit, or add a "Large-Commit-Reason: <why>" line to the message if it is justified.',
  };
}
