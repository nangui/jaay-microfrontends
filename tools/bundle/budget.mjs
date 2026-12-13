// Fails when a web bundle grows past tools/bundle/budget.json (gzip bytes, level 9).
// Run after `pnpm build:web`. `--root <dir>` measures a copy of the repo layout instead.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS, collect } from './report.mjs';

const toRegExp = (pattern) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '[^/]*')}$`);

// budget: { [app]: { total, files: { [pattern]: max gzip bytes of any matching file } } }
export function check(report, budget) {
  const rows = [];
  const errors = [];
  const over = (label, measured, max) => {
    if (measured > max) errors.push(`${label}: ${measured} B gzip > budget ${max} B`);
  };
  for (const [name, { total, files = {} }] of Object.entries(budget)) {
    const app = report.find((a) => a.app === name);
    if (!app) {
      errors.push(`${name}: app not measured`);
      continue;
    }
    rows.push({ app: name, key: 'total', measured: app.total.gzip, budget: total });
    over(`${name} total`, app.total.gzip, total);
    for (const [pattern, max] of Object.entries(files)) {
      const re = toRegExp(pattern);
      const matched = app.files.filter((f) => re.test(f.file));
      if (matched.length === 0) {
        errors.push(`${name} ${pattern}: no file matches; update tools/bundle/budget.json`);
        continue;
      }
      const largest = matched.reduce((a, b) => (b.gzip > a.gzip ? b : a));
      rows.push({ app: name, key: pattern, file: largest.file, measured: largest.gzip, budget: max });
      over(`${name} ${pattern} (${largest.file})`, largest.gzip, max);
    }
  }
  return { rows, errors };
}

const kib = (n) => (n / 1024).toFixed(1);

export function toTable(rows) {
  const lines = ['| App | Budget for | Largest file | Gzip (KiB) | Budget (KiB) | Margin |', '| --- | --- | --- | ---: | ---: | ---: |'];
  for (const r of rows) {
    const margin = (((r.budget - r.measured) / r.budget) * 100).toFixed(1);
    lines.push(`| ${r.app} | ${r.key} | ${r.file ?? ''} | ${kib(r.measured)} | ${kib(r.budget)} | ${margin} % |`);
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--root');
  const root = at > 0 ? resolve(process.argv[at + 1]) : fileURLToPath(new URL('../..', import.meta.url));
  const budget = JSON.parse(readFileSync(new URL('./budget.json', import.meta.url), 'utf8'));
  const { rows, errors } = check(APPS.map(({ app, dir }) => collect(app, join(root, dir))), budget);
  console.log(toTable(rows));
  if (errors.length > 0) {
    console.error(`\nBundle budget exceeded:\n${errors.map((e) => `- ${e}`).join('\n')}`);
    console.error('If the growth is deliberate, raise tools/bundle/budget.json in the same commit and say why in the message.');
    process.exit(1);
  }
}
