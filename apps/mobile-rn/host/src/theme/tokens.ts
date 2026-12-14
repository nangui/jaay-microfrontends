// Generated from packages/design-tokens/tokens.json by `pnpm tokens:mobile`. Do not edit.

export const color = {
  paper: '#f5f1e8',
  card: '#fffdf8',
  chip: '#f1ece2',
  ink: '#1d1b16',
  muted: '#625c50',
  rule: '#e6dfd0',
  accent: '#1f6b4f',
  accent2: '#2f8f69',
  accentDeep: '#173f31',
  accentSoft: '#dcebe3',
  accentWash: '#e9f2ec',
  warmWash: '#f3e9dc',
  danger: '#a8432a',
  dangerSoft: '#f6e2db',
  warn: '#80530f',
  warnSoft: '#f6e7c4',
  onAccent: '#ffffff',
  clayGreenHi: '#4fb388',
  clayMintLo: '#a9cdb9',
  claySandHi: '#ffe8b8',
  claySandLo: '#dcc28a',
} as const;

export const font = {
  display: 'Fraunces',
  body: 'IBM Plex Sans',
  num: 'IBM Plex Mono',
} as const;

export const fontWeight = {
  display: 700,
  body: 400,
  bodyStrong: 600,
  num: 500,
} as const;

export const fontSize = {
  tXs: 12,
  tSm: 13,
  tMd: 14,
  tLg: 18,
  tXl: 24,
  t2xl: 30,
  t3xl: 44,
  tDisplay: 56,
} as const;

export const space = {
  s1: 4,
  s2: 8,
  s3: 12,
  s4: 16,
  s5: 24,
  s6: 32,
  s7: 48,
} as const;

export const radius = {
  rSm: 12,
  rMd: 18,
  rLg: 26,
  rPill: 999,
} as const;

export const size = {
  target: 44,
  ruled: 28,
} as const;

export const shadow = {
  shadow1: { shadowColor: '#1d1b16', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 3, elevation: 2 },
  shadow2: { shadowColor: '#1d1b16', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.16, shadowRadius: 14, elevation: 8 },
  shadowGlow: { shadowColor: '#1f6b4f', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.45, shadowRadius: 15, elevation: 8 },
  shadowInset: { boxShadow: 'inset 3px 3px 7px rgba(98, 92, 80, 0.18), inset -3px -3px 7px rgba(255, 255, 255, 0.9)' },
} as const;

export const glass = {
  background: 'rgba(255, 253, 248, 0.62)',
  blur: 22,
} as const;

export const motion = {
  pop: { durationMs: 900, easing: [0.2, 1.4, 0.4, 1] },
  slide: { durationMs: 600 },
  shimmer: { durationMs: 1400 },
  pulse: { durationMs: 1600, beats: 3 },
  toast: { dwellMs: 4000 },
} as const;

export const radiusDerived = {
  screen: 40,
  capsuleRow: 34,
  sheet: 40,
  tileIco: 10,
  band: 20,
} as const;

/** Radius of a child that shares its container's corner, `gap` inside it; never below 4. */
export const inner = (radius: number, gap: number): number => Math.max(radius - gap, 4);
/** Radius of a container whose child of radius `radius` sits `gap` inside its corner. */
export const outer = (radius: number, gap: number): number => radius + gap;
