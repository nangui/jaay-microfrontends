// The `glass` token: what is behind blurs 22 pt at saturation 1.6, under `card` at 62 %, in a rounded
// pill with a light border and `shadow-2`. With Reduce Transparency on (iOS), an opaque `card`.
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { BlurView } from '@sbaiahmed1/react-native-blur';
import { color, glass, radius, shadow } from '../theme/tokens';

// The library's `light` material, at blurAmount 100, blurs 29.4 pt at saturation 1.8 under a white
// veil of alpha 0x4D; blurAmount scales all three (its materials.ts and MaterialMath.kt). This share
// gives 22 pt and 1.6. The `card` tint on top is thinned so both veils together cover 62 %.
const LIGHT = { radius: 29.4, veil: 0x4d / 255 };
export const GLASS_BLUR_AMOUNT = (glass.blur / LIGHT.radius) * 100;
const tokenAlpha = Number(/([\d.]+)\)$/.exec(glass.background)![1]);
const tintAlpha = 1 - (1 - tokenAlpha) / (1 - (LIGHT.veil * GLASS_BLUR_AMOUNT) / 100);
export const GLASS_TINT = glass.background.replace(/[\d.]+\)$/, `${tintAlpha.toFixed(2)})`);

/** Whether iOS asks for less transparency, kept up to date. Android always answers false. */
function useReducedTransparency(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then((value) => live && setReduced(value));
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduced);
    return () => { live = false; sub.remove(); };
  }, []);
  return reduced;
}

/** Width of the light border; the blur fills the frame inside it. */
export const GLASS_BORDER = 1;

interface Props extends ViewProps {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** The shadow sits on this frame and the blur fills it, clipped to the radius (the library's advice). */
export function GlassSurface({ style, children, ...rest }: Props) {
  const opaque = useReducedTransparency();
  // The fill sits inside the border: its corners are the frame's minus the border (nested radii).
  const outer = StyleSheet.flatten(style)?.borderRadius;
  const fill = [styles.fill, { borderRadius: (typeof outer === 'number' ? outer : radius.rPill) - GLASS_BORDER }];
  return (
    <View style={[styles.frame, style]} {...rest}>
      {opaque ? (
        <View testID="glass opaque" style={[fill, { backgroundColor: color.card }]} />
      ) : (
        <BlurView
          testID="glass blur"
          blurType="light"
          blurAmount={GLASS_BLUR_AMOUNT}
          overlayColor={GLASS_TINT}
          reducedTransparencyFallbackColor={color.card}
          style={fill}
        />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.rPill, borderWidth: GLASS_BORDER, borderColor: 'rgba(255, 255, 255, 0.7)', ...shadow.shadow2 },
  fill: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
});
