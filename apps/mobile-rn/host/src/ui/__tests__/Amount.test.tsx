import { getDefaultNormalizer, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Amount } from '../Amount';
import { family } from '../fonts';

const EXACT = { normalizer: getDefaultNormalizer({ trim: false, collapseWhitespace: false }) };

// In IBM Plex Mono a no-break space is a full digit wide: « 9 300 520 » reads as three numbers apart.
test('an amount in the mono font, its thousands separator in the body font', async () => {
  await render(<Text testID="line" style={{ fontFamily: family.num }}><Amount value={9300520} /></Text>);
  expect(screen.getByTestId('line')).toHaveTextContent('9 300 520', EXACT);
  const seps = screen.getAllByText(' ', EXACT);
  expect(seps).toHaveLength(2);
  for (const sep of seps) expect(sep).toHaveStyle({ fontFamily: family.body, fontWeight: '400' });
});
