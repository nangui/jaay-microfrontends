// Secret detection shared by agent hooks, git hooks and CI. No dependencies.
// High-precision provider patterns only (no entropy check, to avoid lockfile false positives).

const PLACEHOLDER = /^(password|passwd|motdepasse|changeme|secret|\*+|<[^>]*>|\$\{?\w+\}?)$/i;

const PATTERNS = [
  ['polar-token', /\bpolar_[A-Za-z0-9_]{20,}/],
  ['sentry-token', /\bsntry[suh]_[A-Za-z0-9_+/=.-]{20,}/],
  ['github-token', /\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,})/],
  ['aws-access-key', /\bAKIA[0-9A-Z]{16}\b/],
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['firebase-service-account', /"private_key"\s*:/],
];

const POSTGRES = /postgres(?:ql)?:\/\/[^:\s/@]+:([^@\s]+)@/g;
const ALLOW = 'guard:allow-secret';

/** Returns the name of the first secret pattern found in `text`, or null. */
export function findSecret(text) {
  if (typeof text !== 'string' || text === '') return null;
  for (const line of text.split('\n')) {
    if (line.includes(ALLOW)) continue;
    for (const [name, re] of PATTERNS) if (re.test(line)) return name;
    for (const m of line.matchAll(POSTGRES)) if (!PLACEHOLDER.test(m[1])) return 'postgres-password';
  }
  return null;
}

/** True for local env files that are allowed to hold real secrets (git-ignored). */
export function isSecretFile(path) {
  if (typeof path !== 'string') return false;
  const base = path.split('/').pop();
  if (base === '.env.example') return false;
  return base === '.env' || base === '.env.local' || /^\.env\..+\.local$/.test(base);
}

/** Added lines per file from a Codex apply_patch payload, or null if the format is not recognised. */
export function addedLinesFromPatch(patch) {
  if (typeof patch !== 'string' || !patch.trimStart().startsWith('*** Begin Patch')) return null;
  const out = [];
  let current = null;
  for (const line of patch.split('\n')) {
    const header = line.match(/^\*\*\* (Add|Update|Delete) File: (.+)$/);
    if (header) {
      current = { file: header[2].trim(), lines: [] };
      out.push(current);
    } else if (line.startsWith('*** Move to: ') && current) {
      current.file = line.slice('*** Move to: '.length).trim();
    } else if (line.startsWith('+') && current) {
      current.lines.push(line.slice(1));
    }
  }
  return out;
}

/** Added lines per file from `git diff --cached -U0 --no-color` output. */
export function addedLinesFromDiff(diff) {
  const out = [];
  let current = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      const path = line.slice(4).replace(/^b\//, '');
      current = path === '/dev/null' ? null : { file: path, lines: [] };
      if (current) out.push(current);
    } else if (line.startsWith('+') && current) {
      current.lines.push(line.slice(1));
    }
  }
  return out;
}
