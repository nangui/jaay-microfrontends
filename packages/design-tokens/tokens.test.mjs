// tokens.css (web) and tokens.json (mobile apps) must carry exactly the values of docs/design/tokens.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const doc = readFileSync(new URL('../../docs/design/tokens.md', import.meta.url), 'utf8');
const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
const json = JSON.parse(readFileSync(new URL('./tokens.json', import.meta.url), 'utf8'));

const cssVar = (name) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();

/** Colors from the doc's table: | `paper` | `#f5f1e8` |, including `a` / `b` pairs. */
function docColors() {
  const colors = {};
  for (const [, names, values] of doc.matchAll(/^\| (`[^|]+`) \| (`#[^|]+`) \|/gm)) {
    const n = [...names.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const v = [...values.matchAll(/`(#[0-9a-f]{6})`/gi)].map((m) => m[1].toLowerCase());
    n.forEach((name, i) => (colors[name] = v[i]));
  }
  return colors;
}

/** Pixel values listed as `name` 12 or `a`…`b` 4, 8, … in the doc. */
function docPixels() {
  const px = {};
  const scale = doc.match(/Échelle de tailles : (.+)\./)[1];
  for (const [, name, value] of scale.matchAll(/`([\w-]+)` (\d+)/g)) px[name] = Number(value);
  const spacing = doc.match(/\| `s1`…`s7` \| ([\d, ]+) px \|/)[1].split(',').map(Number);
  spacing.forEach((v, i) => (px[`s${i + 1}`] = v));
  const radii = doc.match(/\| `r-sm` \/ `r-md` \/ `r-lg` \/ `r-pill` \| ([\d /]+) px \|/)[1].split('/').map((v) => Number(v.trim()));
  ['r-sm', 'r-md', 'r-lg', 'r-pill'].forEach((name, i) => (px[name] = radii[i]));
  px.target = Number(doc.match(/\| `target` \| (\d+) px/)[1]);
  px.ruled = Number(doc.match(/\| `ruled` \| (\d+) px/)[1]);
  return px;
}

test('the doc lists the expected tokens', () => {
  assert.equal(Object.keys(docColors()).length, 17);
  assert.equal(Object.keys(docPixels()).length, 8 + 7 + 4 + 2);
});

test('every color of the doc is in tokens.css and tokens.json, with the same value', () => {
  for (const [name, value] of Object.entries(docColors())) {
    assert.equal(cssVar(name)?.toLowerCase(), value, `--${name}`);
    assert.equal(json.color[name]?.toLowerCase(), value, `color.${name}`);
  }
});

test('every size, spacing and radius of the doc is in tokens.css and tokens.json', () => {
  for (const [name, value] of Object.entries(docPixels())) {
    assert.equal(cssVar(name), `${value}px`, `--${name}`);
    const group = name.startsWith('t-') ? 'fontSize' : name.startsWith('s') && /^s\d$/.test(name) ? 'space' : name.startsWith('r-') ? 'radius' : 'size';
    assert.equal(json[group]?.[name], value, `${group}.${name}`);
  }
});

test('the three font families are the doc\'s', () => {
  for (const [token, family] of [['font-display', 'Fraunces'], ['font-body', 'IBM Plex Sans'], ['font-num', 'IBM Plex Mono']]) {
    assert.match(doc, new RegExp(`\`${token}\` \\| ${family}`));
    assert.ok(cssVar(token)?.startsWith(`"${family}"`), `--${token}`);
    assert.equal(json.font[token.replace('font-', '')], family);
  }
});

test('tokens.json carries only the font weights of the doc', () => {
  assert.match(doc, /`font-display` \| Fraunces 700 \|/);
  assert.match(doc, /`font-body` \| IBM Plex Sans 400\/600 \|/);
  assert.match(doc, /`font-num` \| IBM Plex Mono 500 /);
  assert.deepEqual(json.fontWeight, { display: 700, body: 400, 'body-strong': 600, num: 500 });
});

test('no presentation-only token leaks into the shared files', () => {
  for (const name of ['canvas', 'frame-a', 'frame-b', 'r-screen', 'r-frame']) {
    assert.equal(cssVar(name), undefined, `--${name}`);
    assert.equal(JSON.stringify(json).includes(`"${name}"`), false, name);
  }
});
