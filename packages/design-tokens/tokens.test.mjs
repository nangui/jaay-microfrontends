// tokens.css (web) and tokens.json (mobile apps) must carry exactly the values of docs/design/tokens.md.
// Tokens the doc marks « mobile seulement » are in tokens.json only: no web screen uses them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deriveRadii } from '../../tools/tokens/generate-mobile.mjs';

const doc = readFileSync(new URL('../../docs/design/tokens.md', import.meta.url), 'utf8');
const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
const json = JSON.parse(readFileSync(new URL('./tokens.json', import.meta.url), 'utf8'));

/** Tokens no web app uses: kept out of tokens.css, which every web-shell page loads. */
const MOBILE_ONLY = ['clay-green-hi', 'clay-mint-lo', 'clay-sand-hi', 'clay-sand-lo', 'shadow-inset'];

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
  assert.equal(Object.keys(docColors()).length, 21);
  assert.equal(Object.keys(docPixels()).length, 8 + 7 + 4 + 2);
});

test('every color of the doc is in tokens.json, and in tokens.css unless mobile only, with the same value', () => {
  for (const [name, value] of Object.entries(docColors())) {
    if (!MOBILE_ONLY.includes(name)) assert.equal(cssVar(name)?.toLowerCase(), value, `--${name}`);
    assert.equal(json.color[name]?.toLowerCase(), value, `color.${name}`);
  }
});

test('the mobile-only tokens are marked in the doc, present in tokens.json and absent from tokens.css', () => {
  const marked = [...doc.matchAll(/^\| (`[^|]+`) \|(?: [^|]+ \|)? mobile seulement\b/gm)].flatMap(([, names]) => [...names.matchAll(/`([^`]+)`/g)].map((m) => m[1]));
  assert.deepEqual(marked.sort(), [...MOBILE_ONLY].sort());
  for (const name of MOBILE_ONLY) {
    assert.ok(name in json.color || name in json.shadow, `tokens.json: ${name}`);
    assert.doesNotMatch(css, new RegExp(`--${name}\\b`), `tokens.css: --${name}`);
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

/** A tokens.json shadow layer written as in tokens.css: 0 2px 6px rgb(29 27 22 / .06). */
const cssLayer = ({ x, y, blur, spread, color, opacity }) => {
  const px = (v) => (v === 0 ? '0' : `${v}px`);
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(' ');
  return [x, y, blur, ...(spread ? [spread] : [])].map(px).join(' ') + ` rgb(${rgb} / ${String(opacity).replace(/^0/, '')})`;
};

test('the shadows, the glass and the pop easing of tokens.json are the ones of tokens.css', () => {
  assert.deepEqual(Object.keys(json.shadow), ['shadow-1', 'shadow-2', 'shadow-glow', 'shadow-inset']);
  for (const [name, { layers, elevation }] of Object.entries(json.shadow)) {
    if (!MOBILE_ONLY.includes(name)) assert.equal(layers.map(cssLayer).join(', '), cssVar(name), `--${name}`);
    // A shadow is inset on every layer or on none; an inset one has no Android elevation.
    const inset = layers.every((l) => l.inset === true);
    assert.ok(inset || layers.every((l) => l.inset === undefined), `${name}: inset on some layers only`);
    assert.ok(Number.isInteger(elevation) && (inset ? elevation === 0 : elevation > 0), `${name}.elevation`);
  }
  assert.equal(cssLayer({ x: 0, y: 0, blur: 0, color: json.glass.background, opacity: json.glass.opacity }).slice(6), cssVar('glass'));
  assert.match(cssVar('blur'), new RegExp(`^blur\\(${json.glass.blur}px\\)`));
  assert.equal(`cubic-bezier(${json.motion.pop.easing.map((v) => String(v).replace(/^0\./, '.')).join(', ')})`, cssVar('ease-pop'));
});

test('every duration of tokens.json is the doc\'s', () => {
  const seconds = (ms) => `${String(ms / 1000).replace('.', ',')} s`;
  for (const name of ['pop', 'slide', 'shimmer', 'pulse']) {
    const row = doc.match(new RegExp(`^\\| \`${name}\` \\|.*$`, 'm'))?.[0];
    assert.ok(row?.includes(seconds(json.motion[name].durationMs)), `${name}: ${row}`);
  }
  assert.match(doc, new RegExp(`\\b${json.motion.pulse.beats} battements`));
  assert.match(doc, new RegExp(`restent ${seconds(json.motion.toast.dwellMs)}`));
});

/** Rows of the doc's « Rayons imbriqués » table: | `screen` | `inner(48, s2)` | 40 px | … */
function docDerivedRadii() {
  const section = doc.split('## Rayons imbriqués')[1]?.split('\n## ')[0] ?? '';
  return [...section.matchAll(/^\| `([\w-]+)` \| `([^`]+)` \| (\d+) px \|/gm)].map(([, name, formula, value]) => ({ name, formula, value: Number(value) }));
}

test('the nested radii of the doc are the formulas of tokens.json, with their computed values', () => {
  const rows = docDerivedRadii();
  assert.deepEqual(rows.map((r) => r.name), Object.keys(json.radiusDerived));
  const values = deriveRadii(json);
  for (const { name, formula, value } of rows) {
    assert.equal(json.radiusDerived[name], formula, `radiusDerived.${name}`);
    assert.equal(values[name.replace(/-(\w)/g, (_, c) => c.toUpperCase())], value, `${name} = ${value} px`);
  }
});

test('the nested radii stay out of tokens.css: the web writes the formula in place', () => {
  for (const name of Object.keys(json.radiusDerived)) assert.equal(cssVar(name), undefined, `--${name}`);
  assert.match(doc, /max\(calc\(var\(--r-md\) - var\(--s2\)\), 4px\)/);
});
