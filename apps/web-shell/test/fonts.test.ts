import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// docs/design/tokens.md: Fraunces 700, IBM Plex Sans 400 and 600, IBM Plex Mono 500. Nothing else ships;
// e2e/fonts.spec.ts checks that every text on the pages asks for one of these faces.
describe('shipped font faces', () => {
  it('are exactly the four of the design tokens', () => {
    const config = readFileSync(new URL('../nuxt.config.ts', import.meta.url), 'utf8');
    const faces = [...config.matchAll(/'@fontsource\/([\w-]+)\/(\d+)\.css'/g)].map(([, family, weight]) => `${family} ${weight}`);
    expect(faces.sort()).toEqual(['fraunces 700', 'ibm-plex-mono 500', 'ibm-plex-sans 400', 'ibm-plex-sans 600']);
  });
});
