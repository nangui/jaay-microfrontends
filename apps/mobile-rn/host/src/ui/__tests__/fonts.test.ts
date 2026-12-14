import { font } from '../../theme/tokens';
import { family } from '../fonts';

test('iOS finds Fraunces by the family written in its file; the others by the token names', () => {
  expect(family).toEqual({ display: 'Fraunces 9pt', body: font.body, num: font.num });
});
