import { expect, test } from 'vitest';
import { formatFcfa } from '../app/utils/money.js';

test('thousands are separated by a no-break space (U+00A0)', () => {
  expect(formatFcfa(184500)).toBe('184 500');
  expect(formatFcfa(5000)).toBe('5 000');
  expect(formatFcfa(1204000)).toBe('1 204 000');
  expect(formatFcfa(950)).toBe('950');
  expect(formatFcfa(0)).toBe('0');
  expect(formatFcfa(-12500)).toBe('-12 500');
});

test('odd amounts still read as money: no "-0", "NaN" or exponent', () => {
  expect(formatFcfa(-0.4)).toBe('0');
  expect(formatFcfa(Number.NaN)).toBe('0');
  expect(formatFcfa(Number.POSITIVE_INFINITY)).toBe('0');
  expect(formatFcfa(1e21)).toBe('1 000 000 000 000 000 000 000');
  expect(formatFcfa(1499.5)).toBe('1 500');
});
