// Bytes of each host JavaScript chunk, by source package, read from its source map.
// Needs a host build with client source maps (see docs/measures.md); prints a markdown table.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'apps/web-shell/.output/public/_nuxt';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function vlq(segment) {
  const out = [];
  let value = 0, shift = 0;
  for (const ch of segment) {
    const digit = B64.indexOf(ch);
    value += (digit & 31) << shift;
    shift += 5;
    if (!(digit & 32)) { out.push(value & 1 ? -(value >> 1) : value >> 1); value = 0; shift = 0; }
  }
  return out;
}

function owner(source) {
  const pkgs = source.match(/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(?:@[^/]+\/)?[^/]+/g);
  if (pkgs) return pkgs.at(-1).replace(/.*node_modules\//, '');
  if (source.startsWith('virtual:') || source.includes('/virtual:')) return 'nuxt (generated)';
  return 'app code';
}

const rows = [];
for (const file of readdirSync(dir).filter((n) => n.endsWith('.js') && existsSync(join(dir, `${n}.map`)))) {
  const lines = readFileSync(join(dir, file), 'utf8').split('\n');
  const map = JSON.parse(readFileSync(join(dir, `${file}.map`), 'utf8'));
  const bytes = {};
  let source = 0;
  map.mappings.split(';').forEach((line, i) => {
    let col = 0;
    const segs = line.split(',').filter(Boolean).map((s) => {
      const d = vlq(s);
      col += d[0];
      if (d.length > 1) source += d[1];
      return [col, d.length > 1 ? owner(map.sources[source]) : '(unmapped)'];
    });
    segs.forEach(([start, who], j) => {
      const end = j + 1 < segs.length ? segs[j + 1][0] : lines[i]?.length ?? start;
      bytes[who] = (bytes[who] ?? 0) + end - start;
    });
  });
  for (const [who, n] of Object.entries(bytes)) rows.push({ file, who, n });
}

console.log('| Chunk | Source | Bytes (minified) |\n| --- | --- | ---: |');
for (const r of rows.sort((a, b) => a.file.localeCompare(b.file) || b.n - a.n)) console.log(`| ${r.file} | ${r.who} | ${r.n} |`);
