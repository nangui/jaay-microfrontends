import { count, fcfa, fcfaGroups, frenchDay } from '../format';

test('amounts group thousands with a non-breaking space', () => {
  expect(fcfa(0)).toBe('0');
  expect(fcfa(950)).toBe('950');
  expect(fcfa(48500)).toBe('48 500');
  expect(fcfa(1234567)).toBe('1 234 567');
});

test('the day in French, as in the mockup: « Mercredi 16 déc. »', () => {
  expect(frenchDay(new Date(2026, 11, 16))).toBe('Mercredi 16 déc.');
  expect(frenchDay(new Date(2027, 2, 1))).toBe('Lundi 1 mars');
  expect(frenchDay(new Date(2027, 7, 15))).toBe('Dimanche 15 août');
});

test('counts: none, one, many', () => {
  const sales = { none: 'Aucune vente', one: 'vente', many: 'ventes' };
  expect(count(0, sales)).toBe('Aucune vente');
  expect(count(1, sales)).toBe('1 vente');
  expect(count(23, sales)).toBe('23 ventes');
});

test('the groups of an amount, for a separator drawn in the body font', () => {
  expect(fcfaGroups(1234567)).toEqual(['1', '234', '567']);
  expect(fcfaGroups(950)).toEqual(['950']);
});
