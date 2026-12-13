// The three mobile theme files are generated from tokens.json and committed: they must match it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { OUTPUTS, render } from './generate-mobile.mjs';

const root = new URL('../../', import.meta.url);
const tokens = JSON.parse(readFileSync(new URL('packages/design-tokens/tokens.json', root), 'utf8'));
const committed = (path) => readFileSync(new URL(path, root), 'utf8');
const camel = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
const hex = (value) => value.slice(1).toUpperCase();

// How each language writes one token, read back from the committed files.
const written = {
  ts: {
    color: (n, v) => `${n}: '${v}',`,
    number: (n, v) => `${n}: ${v},`,
    font: (n, v) => `${n}: '${v}',`,
    weight: (n, v) => `${n}: ${v},`,
  },
  dart: {
    color: (n, v) => `static const ${n} = Color(0xFF${hex(v)});`,
    number: (n, v) => `static const double ${n} = ${v};`,
    font: (n, v) => `static const ${n} = '${v}';`,
    weight: (n, v) => `static const ${n} = FontWeight.w${v};`,
  },
  kotlin: {
    color: (n, v) => `val ${n} = Color(0xFF${hex(v)})`,
    number: (n, v, group) => `val ${n} = ${v}.${group === 'fontSize' ? 'sp' : 'dp'}`,
    font: (n, v) => `const val ${n} = "${v}"`,
    weight: (n, v) => `val ${n} = FontWeight.W${v}`,
  },
};

test('generating from tokens.json reproduces the three committed files byte for byte', () => {
  const files = render(tokens);
  assert.deepEqual(Object.keys(files).sort(), Object.values(OUTPUTS).sort());
  for (const [path, content] of Object.entries(files)) assert.equal(committed(path), content, path);
});

test('a changed token changes every generated file', () => {
  const before = render(tokens);
  const after = render({ ...tokens, color: { ...tokens.color, paper: '#000000' } });
  for (const path of Object.values(OUTPUTS)) assert.notEqual(after[path], before[path], path);
});

for (const [lang, path] of Object.entries(OUTPUTS)) {
  test(`${lang}: every color, font, weight, size and spacing of tokens.json, same name in camelCase, same value`, () => {
    const file = committed(path);
    const has = (line) => assert.ok(file.includes(line), `${path} lacks: ${line}`);
    for (const [name, value] of Object.entries(tokens.color)) has(written[lang].color(camel(name), value));
    for (const [name, value] of Object.entries(tokens.font)) has(written[lang].font(camel(name), value));
    for (const [name, value] of Object.entries(tokens.fontWeight)) has(written[lang].weight(camel(name), value));
    for (const group of ['fontSize', 'space', 'radius', 'size']) {
      for (const [name, value] of Object.entries(tokens[group])) has(written[lang].number(camel(name), value, group));
    }
  });
}
