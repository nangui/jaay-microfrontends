import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// Vercel compiles a `headers` source with path-to-regexp: outside a group every character is literal,
// a `( )` group is a raw regular expression, and the whole path must match. This covers that subset;
// named parameters (`:name`) and modifiers outside a group are refused rather than guessed.
function sourceToRegExp(source: string): RegExp {
  let out = '';
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\\') {
      const next = source[++i];
      out += depth ? `\\${next}` : next.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    } else if (c === '(') {
      depth++;
      out += c;
    } else if (c === ')') {
      depth--;
      out += c;
    } else if (depth) {
      out += c;
    } else if (/[:*+?{}]/.test(c)) {
      throw new Error(`unsupported path-to-regexp syntax "${c}" in ${source}`);
    } else {
      out += c.replace(/[.^$|[\]/]/g, '\\$&');
    }
  }
  return new RegExp(`^${out}$`);
}

const immutable = 'public, max-age=31536000, immutable';
type Rule = { source: string; headers: { key: string; value: string }[] };
const configFile = new URL('../vercel.json', import.meta.url);
const rules: Rule[] = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')).headers ?? [] : [];

function cacheControl(path: string): string | undefined {
  const values = rules
    .filter((rule) => sourceToRegExp(rule.source).test(path))
    .flatMap((rule) => rule.headers.filter((h) => h.key.toLowerCase() === 'cache-control').map((h) => h.value));
  return values.at(-1);
}

// Real names, published by `pnpm federation` before the tests run.
const federationDir = new URL('../public/federation/', import.meta.url);
const files = readdirSync(federationDir);
const entry = JSON.parse(readFileSync(new URL('remoteEntry.json', federationDir), 'utf8'));

test('the source helper follows the path-to-regexp rules it relies on', () => {
  expect(sourceToRegExp('/(.*).js').test('/a.js')).toBe(true);
  expect(sourceToRegExp('/(.*).js').test('/ajs')).toBe(false);
  expect(sourceToRegExp('/(remoteEntry|importmap).json').test('/importmap.json')).toBe(true);
});

test('every hashed file the host publishes under /federation/ is cached for a year', () => {
  const scripts = files.filter((f) => f.endsWith('.js'));
  expect(scripts).toContain(entry.shared.find((s: { packageName: string }) => s.packageName === 'vue').outFileName);
  for (const file of scripts) expect(cacheControl(`/federation/${file}`), file).toBe(immutable);
});

test('the federation manifests keep their default revalidation', () => {
  expect(files).toEqual(expect.arrayContaining(['remoteEntry.json', 'importmap.json']));
  for (const file of ['remoteEntry.json', 'importmap.json']) expect(cacheControl(`/federation/${file}`)).toBeUndefined();
});

test('an unhashed name is not cached immutable', () => {
  expect(cacheControl('/federation/vue.js')).toBeUndefined();
  expect(cacheControl('/federation/vue.short.js')).toBeUndefined();
});
