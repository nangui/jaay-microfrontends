// The three mobile theme files are generated from tokens.json and committed: they must match it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { OUTPUTS, deriveRadii, inner, outer, render } from './generate-mobile.mjs';

const root = new URL('../../', import.meta.url);
const tokens = JSON.parse(readFileSync(new URL('packages/design-tokens/tokens.json', root), 'utf8'));
const committed = (path) => readFileSync(new URL(path, root), 'utf8');
const camel = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
const hex = (value) => value.slice(1).toUpperCase();
const pascal = (name) => name[0].toUpperCase() + name.slice(1);
/** ARGB with the alpha of an opacity, for Dart and Kotlin. */
const argb = (color, opacity) => `0x${Math.round(opacity * 255).toString(16).padStart(2, '0').toUpperCase()}${hex(color)}`;
const rgba = (color, opacity) => `rgba(${[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(', ')}, ${opacity})`;
const dp = (v) => (v < 0 ? `(${v}).dp` : `${v}.dp`);
const isInset = (s) => s.layers.every((l) => l.inset);
/** Flutter and Compose have no inset shadow: their files name it without a value. */
const noInset = (n) => `// ${n}: inset shadow, drawn in React Native only.`;
/** An inset shadow in React Native: boxShadow's web syntax, every layer (New Architecture). */
const boxShadow = (s) => s.layers.map((l) => `inset ${l.x}px ${l.y}px ${l.blur}px ${rgba(l.color, l.opacity)}`).join(', ');

// How each language writes one token, read back from the committed files.
const written = {
  ts: {
    color: (n, v) => `${n}: '${v}',`,
    number: (n, v) => `${n}: ${v},`,
    font: (n, v) => `${n}: '${v}',`,
    weight: (n, v) => `${n}: ${v},`,
    // React Native draws one shadow: the widest layer, plus an Android elevation.
    shadow: (n, s) => {
      if (isInset(s)) return `${n}: { boxShadow: '${boxShadow(s)}' },`;
      const l = s.layers.at(-1);
      return `${n}: { shadowColor: '${l.color}', shadowOffset: { width: ${l.x}, height: ${l.y} }, shadowOpacity: ${l.opacity}, shadowRadius: ${l.blur / 2}, elevation: ${s.elevation} },`;
    },
    glass: (g) => [`background: '${rgba(g.background, g.opacity)}',`, `blur: ${g.blur},`],
    motion: (n, m) => [`${n}: ${JSON.stringify(m).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ').replace(/^\{/, '{ ').replace(/\}$/, ' }')},`],
  },
  dart: {
    color: (n, v) => `static const ${n} = Color(0xFF${hex(v)});`,
    number: (n, v) => `static const double ${n} = ${v};`,
    font: (n, v) => `static const ${n} = '${v}';`,
    weight: (n, v) => `static const ${n} = FontWeight.w${v};`,
    shadow: (n, s) => isInset(s) ? [noInset(n)] : [
      `static const ${n} = [`,
      ...s.layers.map((l) => `BoxShadow(color: Color(${argb(l.color, l.opacity)}), offset: Offset(${l.x}, ${l.y}), blurRadius: ${l.blur}${l.spread ? `, spreadRadius: ${l.spread}` : ''}),`),
    ],
    glass: (g) => [`static const background = Color(${argb(g.background, g.opacity)});`, `static const double blur = ${g.blur};`],
    motion: (n, m) => [
      ...(m.durationMs ? [`static const ${n} = Duration(milliseconds: ${m.durationMs});`] : []),
      ...(m.dwellMs ? [`static const ${n}Dwell = Duration(milliseconds: ${m.dwellMs});`] : []),
      ...(m.beats ? [`static const int ${n}Beats = ${m.beats};`] : []),
      ...(m.easing ? [`static const ease${pascal(n)} = Cubic(${m.easing.join(', ')});`] : []),
    ],
  },
  kotlin: {
    color: (n, v) => `val ${n} = Color(0xFF${hex(v)})`,
    number: (n, v, group) => `val ${n} = ${v}.${group === 'fontSize' ? 'sp' : 'dp'}`,
    font: (n, v) => `const val ${n} = "${v}"`,
    weight: (n, v) => `val ${n} = FontWeight.W${v}`,
    shadow: (n, s) => isInset(s) ? [noInset(n)] : [
      `val ${n} = listOf(`,
      ...s.layers.map((l) => `ShadowLayer(Color(${argb(l.color, l.opacity)}), ${dp(l.x)}, ${dp(l.y)}, ${dp(l.blur)}, ${dp(l.spread)}),`),
      `val ${n} = ${s.elevation}.dp`,
    ],
    glass: (g) => [`val background = Color(${argb(g.background, g.opacity)})`, `val blur = ${g.blur}.dp`],
    motion: (n, m) => [
      ...(m.durationMs ? [`const val ${n}DurationMs = ${m.durationMs}`] : []),
      ...(m.dwellMs ? [`const val ${n}DwellMs = ${m.dwellMs}`] : []),
      ...(m.beats ? [`const val ${n}Beats = ${m.beats}`] : []),
      ...(m.easing ? [`val ease${pascal(n)} = CubicBezierEasing(${m.easing.map((v) => `${v}f`).join(', ')})`] : []),
    ],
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

for (const [lang, path] of Object.entries(OUTPUTS)) {
  test(`${lang}: every shadow, the glass and every motion of tokens.json, same name in camelCase, same value`, () => {
    const file = committed(path);
    const has = (line) => assert.ok(file.includes(line), `${path} lacks: ${line}`);
    const lines = (value) => [value].flat().forEach(has);
    for (const [name, value] of Object.entries(tokens.shadow)) lines(written[lang].shadow(camel(name), value));
    lines(written[lang].glass(tokens.glass));
    for (const [name, value] of Object.entries(tokens.motion)) lines(written[lang].motion(camel(name), value));
  });
}

test('an inset shadow has no value in Dart and Kotlin, and no Android elevation', () => {
  const inset = Object.keys(tokens.shadow).filter((name) => isInset(tokens.shadow[name])).map(camel);
  assert.ok(inset.length > 0);
  for (const n of inset) {
    assert.ok(!committed(OUTPUTS.dart).includes(`static const ${n} `), `dart: ${n}`);
    assert.ok(!committed(OUTPUTS.kotlin).includes(`val ${n} `), `kotlin: ${n}`);
    assert.ok(!committed(OUTPUTS.ts).includes(`${n}: { shadowColor`), `ts: ${n}`);
  }
});

test('nested radii: inner() floors at 4, outer() adds the gap', () => {
  assert.equal(inner(26, 16), 10);
  assert.equal(inner(12, 16), 4);
  assert.equal(outer(12, 8), 20);
});

test('the derived radii of tokens.json come from their formulas', () => {
  assert.deepEqual(deriveRadii(tokens), { screen: 40, capsuleRow: 34, sheet: 40, tileIco: 10, band: 20 });
  assert.throws(() => deriveRadii({ ...tokens, radiusDerived: { x: 'inner(r-huge, s2)' } }), /r-huge/);
  assert.throws(() => deriveRadii({ ...tokens, radiusDerived: { x: 'r-lg - s2' } }), /x/);
});

test('every language carries the derived radii and the two helpers', () => {
  const radii = Object.entries(deriveRadii(tokens));
  const lines = {
    ts: [...radii.map(([n, v]) => `${n}: ${v},`), 'export const inner = (radius: number, gap: number): number => Math.max(radius - gap, 4);', 'export const outer = (radius: number, gap: number): number => radius + gap;'],
    dart: [...radii.map(([n, v]) => `static const double ${n} = ${v};`), 'static double inner(double radius, double gap) => math.max(radius - gap, 4.0);', 'static double outer(double radius, double gap) => radius + gap;'],
    kotlin: [...radii.map(([n, v]) => `val ${n} = ${v}.dp`), 'fun inner(radius: Dp, gap: Dp): Dp = maxOf(radius - gap, 4.dp)', 'fun outer(radius: Dp, gap: Dp): Dp = radius + gap'],
  };
  for (const [lang, path] of Object.entries(OUTPUTS)) {
    for (const line of lines[lang]) assert.ok(committed(path).includes(line), `${path} lacks: ${line}`);
  }
});
