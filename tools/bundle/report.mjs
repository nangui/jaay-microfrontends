// Size of every JavaScript and CSS file the web apps serve: raw, gzip (level 9) and brotli
// (quality 11). Run after `pnpm build:web`. Markdown table by default, `--json` for tools.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';

const root = fileURLToPath(new URL('../..', import.meta.url));

export const APPS = [
  { app: 'web-shell', dir: 'apps/web-shell/.output/public' },
  { app: 'web-modules', dir: 'apps/web-modules/dist' },
  { app: 'web-admin', dir: 'apps/web-admin/dist' },
];

export function sizes(buffer) {
  return {
    raw: buffer.length,
    gzip: gzipSync(buffer, { level: 9 }).length,
    brotli: brotliCompressSync(buffer, { params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY } }).length,
  };
}

export function collect(app, dir) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(js|css)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name))
    .map((path) => ({ file: relative(dir, path).split(sep).join('/'), ...sizes(readFileSync(path)) }))
    .sort((a, b) => a.file.localeCompare(b.file));
  const total = { raw: 0, gzip: 0, brotli: 0 };
  for (const f of files) for (const k of Object.keys(total)) total[k] += f[k];
  return { app, files, total };
}

const kib = (n) => (n / 1024).toFixed(1);

export function toMarkdown(report) {
  const lines = ['| App | File | Raw (KiB) | Gzip (KiB) | Brotli (KiB) |', '| --- | --- | ---: | ---: | ---: |'];
  for (const { app, files, total } of report) {
    for (const f of files) lines.push(`| ${app} | ${f.file} | ${kib(f.raw)} | ${kib(f.gzip)} | ${kib(f.brotli)} |`);
    lines.push(`| ${app} | **total** | ${kib(total.raw)} | ${kib(total.gzip)} | ${kib(total.brotli)} |`);
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const report = APPS.map(({ app, dir }) => collect(app, join(root, dir)));
  console.log(process.argv.includes('--json') ? JSON.stringify(report, null, 2) : toMarkdown(report));
}
