// Writes the theme constants of the three mobile apps from packages/design-tokens/tokens.json:
// colors, font families and weights, font sizes, spacing, radii and sizes, shadows, glass and motion,
// under the same names in camelCase, plus the nested radii computed from their formulas (`radiusDerived`). Run `pnpm tokens:mobile` after changing tokens.json and commit the three files.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const OUTPUTS = {
  ts: 'apps/mobile-rn/host/src/theme/tokens.ts',
  dart: 'apps/mobile-flutter/packages/core/lib/tokens.g.dart',
  kotlin: 'apps/mobile-kmp/shared/src/commonMain/kotlin/dev/jaay/theme/Tokens.kt',
};

const HEADER = 'Generated from packages/design-tokens/tokens.json by `pnpm tokens:mobile`. Do not edit.';
const NUMBER_GROUPS = ['fontSize', 'space', 'radius', 'size'];

const camel = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
const argb = (hex) => `0xFF${hex.slice(1).toUpperCase()}`;
const entries = (group) => Object.entries(group).map(([name, value]) => [camel(name), value]);
const pascal = (name) => name[0].toUpperCase() + name.slice(1);
const dp = (v) => (v < 0 ? `(${v}).dp` : `${v}.dp`);
/** ARGB with the alpha of an opacity, for Dart and Kotlin: #1d1b16 at 0.16 → 0x291D1B16. */
const argbAlpha = (hex, opacity) => `0x${Math.round(opacity * 255).toString(16).padStart(2, '0').toUpperCase()}${hex.slice(1).toUpperCase()}`;
/** Inset shadows (every layer `inset`): React Native only, Flutter and Compose have none. */
const isInset = ({ layers }) => layers.every((l) => l.inset);
const noInset = (n) => `// ${n}: inset shadow, drawn in React Native only.`;
const rgba = (hex, opacity) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${opacity})`;

/** Smallest corner drawn: below it a corner reads as a mistake (docs/design/tokens.md « Rayons imbriqués »). */
const RADIUS_FLOOR = 4;
/** Radius of a child that shares its container's corner, `gap` inside it. */
export const inner = (radius, gap) => Math.max(radius - gap, RADIUS_FLOOR);
/** Radius of a container whose child of radius `radius` sits `gap` inside its corner. */
export const outer = (radius, gap) => radius + gap;

/**
 * `radiusDerived` of tokens.json, computed: each formula is `inner(a, b)` or `outer(a, b)`, where an
 * operand is a number, a token of space, radius or size, or a token divided by a number (`target / 2`).
 */
export function deriveRadii(t) {
  const named = { ...t.space, ...t.radius, ...t.size };
  const operand = (text, name) => {
    const m = /^([\w-]+)(?: \/ (\d+))?$/.exec(text.trim());
    const value = m && (/^\d+$/.test(m[1]) ? Number(m[1]) : named[m[1]]);
    if (value === undefined || value === null) throw new Error(`radiusDerived.${name}: unknown operand ${text}`);
    return m[2] ? value / Number(m[2]) : value;
  };
  return Object.fromEntries(Object.entries(t.radiusDerived).map(([name, formula]) => {
    const m = /^(inner|outer)\(([^,]+),([^)]+)\)$/.exec(formula);
    if (!m) throw new Error(`radiusDerived.${name}: ${formula} is not inner(a, b) nor outer(a, b)`);
    return [camel(name), (m[1] === 'inner' ? inner : outer)(operand(m[2], name), operand(m[3], name))];
  }));
}

/** Names of one motion entry's constants in Dart and Kotlin, from its keys in tokens.json. */
function motionLines(name, m, line) {
  const known = ['durationMs', 'dwellMs', 'beats', 'easing'];
  for (const key of Object.keys(m)) if (!known.includes(key)) throw new Error(`motion.${name}.${key}: unknown`);
  return known.filter((key) => key in m).map((key) => line(key, m[key]));
}

function typescript(t) {
  const object = (name, group, format) =>
    `export const ${name} = {\n${entries(group).map(([n, v]) => `  ${n}: ${format(v)},\n`).join('')}} as const;\n`;
  const blocks = [
    object('color', t.color, (v) => `'${v}'`),
    object('font', t.font, (v) => `'${v}'`),
    object('fontWeight', t.fontWeight, String),
    ...NUMBER_GROUPS.map((g) => object(g, t[g], String)),
    // One shadow per view in React Native: the widest layer (iOS radius is half the CSS blur), plus elevation for Android.
    // An inset shadow uses boxShadow instead, every layer (New Architecture; Android 10 and later).
    object('shadow', t.shadow, ({ layers, elevation }) => {
      if (isInset({ layers })) return `{ boxShadow: '${layers.map((l) => `inset ${l.x}px ${l.y}px ${l.blur}px ${rgba(l.color, l.opacity)}`).join(', ')}' }`;
      const l = layers.at(-1);
      return `{ shadowColor: '${l.color}', shadowOffset: { width: ${l.x}, height: ${l.y} }, shadowOpacity: ${l.opacity}, shadowRadius: ${l.blur / 2}, elevation: ${elevation} }`;
    }),
    `export const glass = {\n  background: '${rgba(t.glass.background, t.glass.opacity)}',\n  blur: ${t.glass.blur},\n} as const;\n`,
    object('motion', t.motion, (m) => `{ ${Object.entries(m).map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`).join(', ')} }`),
    object('radiusDerived', deriveRadii(t), String),
    `/** Radius of a child that shares its container's corner, \`gap\` inside it; never below ${RADIUS_FLOOR}. */\n`
      + `export const inner = (radius: number, gap: number): number => Math.max(radius - gap, ${RADIUS_FLOOR});\n`
      + '/** Radius of a container whose child of radius `radius` sits `gap` inside its corner. */\n'
      + 'export const outer = (radius: number, gap: number): number => radius + gap;\n',
  ];
  return `// ${HEADER}\n\n${blocks.join('\n')}`;
}

function dart(t) {
  const klass = (name, group, line) =>
    `abstract final class Token${name} {\n${entries(group).map(([n, v]) => `  ${line(n, v)}\n`).join('')}}\n`;
  const blocks = [
    klass('Color', t.color, (n, v) => `static const ${n} = Color(${argb(v)});`),
    klass('Font', t.font, (n, v) => `static const ${n} = '${v}';`),
    klass('FontWeight', t.fontWeight, (n, v) => `static const ${n} = FontWeight.w${v};`),
    ...NUMBER_GROUPS.map((g) => klass(pascal(g), t[g], (n, v) => `static const double ${n} = ${v};`)),
    klass('Shadow', t.shadow, (n, { layers }) => isInset({ layers }) ? noInset(n) : [
      `static const ${n} = [`,
      ...layers.map((l) => `    BoxShadow(color: Color(${argbAlpha(l.color, l.opacity)}), offset: Offset(${l.x}, ${l.y}), blurRadius: ${l.blur}${l.spread ? `, spreadRadius: ${l.spread}` : ''}),`),
      '  ];',
    ].join('\n')),
    `abstract final class TokenGlass {\n  static const background = Color(${argbAlpha(t.glass.background, t.glass.opacity)});\n  static const double blur = ${t.glass.blur};\n}\n`,
    `abstract final class TokenMotion {\n${entries(t.motion).flatMap(([n, m]) => motionLines(n, m, (key, v) => ({
      durationMs: `static const ${n} = Duration(milliseconds: ${v});`,
      dwellMs: `static const ${n}Dwell = Duration(milliseconds: ${v});`,
      beats: `static const int ${n}Beats = ${v};`,
      easing: `static const ease${pascal(n)} = Cubic(${[v].flat().join(', ')});`,
    })[key])).map((l) => `  ${l}\n`).join('')}}\n`,
    klass('RadiusDerived', deriveRadii(t), (n, v) => `static const double ${n} = ${v};`).replace(/}\n$/, [
      `  static double inner(double radius, double gap) => math.max(radius - gap, ${RADIUS_FLOOR}.0);\n`,
      '  static double outer(double radius, double gap) => radius + gap;\n}\n',
    ].join('')),
  ];
  const imports = `import 'dart:math' as math;\n\n${['animation', 'painting'].map((lib) => `import 'package:flutter/${lib}.dart';\n`).join('')}`;
  return `// ${HEADER}\n\n${imports}\n${blocks.join('\n')}`;
}

function kotlin(t) {
  const object = (name, group, line) =>
    `    object ${name} {\n${entries(group).map(([n, v]) => `        ${line(n, v)}\n`).join('')}    }\n`;
  const blocks = [
    object('Colors', t.color, (n, v) => `val ${n} = Color(${argb(v)})`),
    object('Fonts', t.font, (n, v) => `const val ${n} = "${v}"`),
    object('FontWeights', t.fontWeight, (n, v) => `val ${n} = FontWeight.W${v}`),
    ...NUMBER_GROUPS.map((g) => object(pascal(g), t[g], (n, v) => `val ${n} = ${v}.${g === 'fontSize' ? 'sp' : 'dp'}`)),
    object('Shadows', t.shadow, (n, { layers }) => isInset({ layers }) ? noInset(n) : [
      `val ${n} = listOf(`,
      ...layers.map((l) => `            ShadowLayer(Color(${argbAlpha(l.color, l.opacity)}), ${[l.x, l.y, l.blur, l.spread].map(dp).join(', ')}),`),
      '        )',
    ].join('\n')),
    object('Elevations', Object.fromEntries(Object.entries(t.shadow).filter(([, s]) => !isInset(s)).map(([n, s]) => [n, s.elevation])), (n, v) => `val ${n} = ${v}.dp`),
    `    object Glass {\n        val background = Color(${argbAlpha(t.glass.background, t.glass.opacity)})\n        val blur = ${t.glass.blur}.dp\n    }\n`,
    `    object Motion {\n${entries(t.motion).flatMap(([n, m]) => motionLines(n, m, (key, v) => ({
      durationMs: `const val ${n}DurationMs = ${v}`,
      dwellMs: `const val ${n}DwellMs = ${v}`,
      beats: `const val ${n}Beats = ${v}`,
      easing: `val ease${pascal(n)} = CubicBezierEasing(${[v].flat().map((x) => `${x}f`).join(', ')})`,
    })[key])).map((l) => `        ${l}\n`).join('')}    }\n`,
    object('RadiusDerived', deriveRadii(t), (n, v) => `val ${n} = ${v}.dp`).replace(/    }\n$/, [
      `        fun inner(radius: Dp, gap: Dp): Dp = maxOf(radius - gap, ${RADIUS_FLOOR}.dp)\n`,
      '        fun outer(radius: Dp, gap: Dp): Dp = radius + gap\n    }\n',
    ].join('')),
  ];
  const imports = [
    'androidx.compose.animation.core.CubicBezierEasing',
    ...['graphics.Color', 'text.font.FontWeight', 'unit.Dp', 'unit.dp', 'unit.sp'].map((i) => `androidx.compose.ui.${i}`),
  ];
  return [
    `// ${HEADER}\n\npackage dev.jaay.theme\n\n`,
    imports.map((i) => `import ${i}\n`).join(''),
    `\nobject Tokens {\n`,
    '    /** One layer of a shadow, as in CSS: offset, blur and spread. */\n',
    '    data class ShadowLayer(val color: Color, val offsetX: Dp, val offsetY: Dp, val blur: Dp, val spread: Dp)\n\n',
    `${blocks.join('\n')}}\n`,
  ].join('');
}

/** The content of each generated file, keyed by its path from the repository root. */
export function render(tokens) {
  return { [OUTPUTS.ts]: typescript(tokens), [OUTPUTS.dart]: dart(tokens), [OUTPUTS.kotlin]: kotlin(tokens) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../../', import.meta.url);
  const tokens = JSON.parse(readFileSync(new URL('packages/design-tokens/tokens.json', root), 'utf8'));
  for (const [path, content] of Object.entries(render(tokens))) {
    const file = fileURLToPath(new URL(path, root));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    console.log(`wrote ${path}`);
  }
}
