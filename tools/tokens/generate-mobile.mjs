// Writes the theme constants of the three mobile apps from packages/design-tokens/tokens.json:
// colors, font families and weights, font sizes, spacing, radii and sizes, under the same names in
// camelCase. Run `pnpm tokens:mobile` after changing tokens.json and commit the three files.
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

function typescript(t) {
  const object = (name, group, format) =>
    `export const ${name} = {\n${entries(group).map(([n, v]) => `  ${n}: ${format(v)},\n`).join('')}} as const;\n`;
  const blocks = [
    object('color', t.color, (v) => `'${v}'`),
    object('font', t.font, (v) => `'${v}'`),
    object('fontWeight', t.fontWeight, String),
    ...NUMBER_GROUPS.map((g) => object(g, t[g], String)),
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
  ];
  return `// ${HEADER}\n\nimport 'dart:ui';\n\n${blocks.join('\n')}`;
}

function kotlin(t) {
  const object = (name, group, line) =>
    `    object ${name} {\n${entries(group).map(([n, v]) => `        ${line(n, v)}\n`).join('')}    }\n`;
  const blocks = [
    object('Colors', t.color, (n, v) => `val ${n} = Color(${argb(v)})`),
    object('Fonts', t.font, (n, v) => `const val ${n} = "${v}"`),
    object('FontWeights', t.fontWeight, (n, v) => `val ${n} = FontWeight.W${v}`),
    ...NUMBER_GROUPS.map((g) => object(pascal(g), t[g], (n, v) => `val ${n} = ${v}.${g === 'fontSize' ? 'sp' : 'dp'}`)),
  ];
  const imports = ['graphics.Color', 'text.font.FontWeight', 'unit.dp', 'unit.sp'];
  return [
    `// ${HEADER}\n\npackage dev.jaay.theme\n\n`,
    imports.map((i) => `import androidx.compose.ui.${i}\n`).join(''),
    `\nobject Tokens {\n${blocks.join('\n')}}\n`,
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
