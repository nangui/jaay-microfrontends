#!/usr/bin/env node
// View guard: a Vue view never calls the API itself; it goes through an injected service (ADR 0011).
// Usage: node tools/guards/views.mjs [file.vue ...]   (no argument: every view under the web roots)
// Wiring stays allowed: RemoteModule.vue passing useApi() / useRealtime() as props, a remote root
// calling createXService(props.api). Whole-line comments are skipped; code with a trailing comment is not.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOTS = ['apps/web-shell/app', 'apps/web-modules/src', 'apps/web-admin/src', 'packages/web-kit/src'];
export const HINT = 'move the call into a service under services/ and inject it, see ADR 0011';

const RULES = [
  [/\.(GET|POST|PUT|PATCH|DELETE)\(/, (m) => `HTTP call .${m[1]}(`],
  [/\bfetch\(/, () => 'HTTP call fetch('],
  [/\bnew\s+WebSocket\(/, () => 'new WebSocket('],
  [/\b(?:import|from)\b.*['"][^'"]*\b(api-client|openapi-fetch|realtime-client)\b[^'"]*['"]/, (m) => `imports ${m[1]}`],
];

const COMMENT = /^\s*(\/\/|\/\*|\*|<!--)/;

/** API calls found in a view's source: one { line, rule } per offending line (first rule that matches). */
export function findApiCalls(source) {
  const found = [];
  source.split('\n').forEach((text, i) => {
    if (COMMENT.test(text)) return;
    for (const [re, rule] of RULES) {
      const m = text.match(re);
      if (m) {
        found.push({ line: i + 1, rule: rule(m) });
        break;
      }
    }
  });
  return found;
}

/** True for a .vue file under one of the web roots, outside node_modules. */
export function isView(path) {
  return path.endsWith('.vue') && !path.includes('node_modules/') && ROOTS.some((root) => path.startsWith(`${root}/`));
}

/** Every view under the web roots, as repo-relative paths. */
function allViews() {
  return ROOTS.filter((root) => existsSync(root))
    .flatMap((root) => readdirSync(root, { recursive: true }).map((f) => `${root}/${f}`.split('\\').join('/')))
    .filter(isView)
    .sort();
}

/** Problems as "file:line: rule" for the given files, read from `read(file)`. */
export function checkViews(files, read) {
  return files.filter(isView).flatMap((file) => findApiCalls(read(file)).map(({ line, rule }) => `${file}:${line}: ${rule}`));
}

function main(args) {
  const files = args.length ? args : allViews();
  const problems = checkViews(files, (f) => readFileSync(join(process.cwd(), f), 'utf8'));
  if (problems.length) {
    process.stderr.write(`API call in a view:\n${problems.map((p) => `  - ${p}`).join('\n')}\nHint: ${HINT}.\n`);
    process.exit(1);
  }
  process.stdout.write(`Checked ${files.filter(isView).length} view(s), no API call.\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
