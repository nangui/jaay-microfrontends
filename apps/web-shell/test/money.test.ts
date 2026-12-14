import { expect, test } from 'vitest';
import { fcfaGroups, formatFcfa } from '../app/utils/money.js';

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

test('the groups of an amount, for a separator drawn in the body font', () => {
  expect(fcfaGroups(1204000)).toEqual(['1', '204', '000']);
  expect(fcfaGroups(950)).toEqual(['950']);
  expect(fcfaGroups(-12500)).toEqual(['-12', '500']);
  expect(fcfaGroups(1204000).join('\u00a0')).toBe(formatFcfa(1204000));
});
