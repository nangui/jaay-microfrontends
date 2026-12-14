import { AccessibilityInfo, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { GLASS_BORDER, GlassSurface } from '../GlassSurface';
import { color, glass } from '../../theme/tokens';

afterEach(() => jest.restoreAllMocks());

test('blurs what is behind it by the glass token, under the glass veil, with its content on top', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
  await render(<GlassSurface><Text>Dedans</Text></GlassSurface>);
  const blur = await screen.findByTestId('glass blur');
  // The `light` material blurs 29.4 pt at saturation 1.8 at 100: 22 pt and 1.6 at this share.
  expect(blur.props.blurType).toBe('light');
  expect((blur.props.blurAmount * 29.4) / 100).toBeCloseTo(glass.blur, 1);
  // The material's white veil (alpha 0x4D at 100) and the card tint over it cover 62 % together.
  const tint = Number(/([\d.]+)\)$/.exec(blur.props.overlayColor)![1]);
  const veil = ((0x4d / 255) * blur.props.blurAmount) / 100;
  expect(blur.props.overlayColor).toMatch(/^rgba\(255, 253, 248, /);
  expect(1 - (1 - veil) * (1 - tint)).toBeCloseTo(0.62, 2);
  expect(blur.props.reducedTransparencyFallbackColor).toBe(color.card);
  expect(screen.getByText('Dedans')).toBeOnTheScreen();
});

test('with Reduce Transparency on, an opaque card and no blur', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(true);
  await render(<GlassSurface><Text>Dedans</Text></GlassSurface>);
  expect(await screen.findByTestId('glass opaque')).toHaveStyle({ backgroundColor: color.card });
  expect(screen.queryByTestId('glass blur')).toBeNull();
});

test('the blur fills the frame inside its border: its radius is the frame radius minus the border', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
  await render(<GlassSurface style={{ borderRadius: 40 }}><Text>Dedans</Text></GlassSurface>);
  expect(await screen.findByTestId('glass blur')).toHaveStyle({ borderRadius: 40 - GLASS_BORDER });
});
