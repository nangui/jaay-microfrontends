// Writes the theme constants of the three mobile apps from packages/design-tokens/tokens.json:
// colors, font families and weights, font sizes, spacing, radii and sizes, shadows, glass and motion,
// under the same names in camelCase. Run `pnpm tokens:mobile` after changing tokens.json and commit the three files.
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
/** Inset shadows (every layer `inset`): web and React Native only, Flutter and Compose have none. */
const isInset = ({ layers }) => layers.every((l) => l.inset);
const noInset = (n) => `// ${n}: inset shadow, drawn on the web and in React Native only.`;
const rgba = (hex, opacity) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${opacity})`;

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
  ];
  const imports = ['animation', 'painting'].map((lib) => `import 'package:flutter/${lib}.dart';\n`).join('');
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
