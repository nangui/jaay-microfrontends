// The mockups' loading shimmer (`.skeleton`): blocks that breathe while the first answer comes.
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { motion } from '../theme/tokens';

export function Shimmer({ testID, style, children }: { testID?: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const half = motion.shimmer.durationMs / 2;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: half, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.5, duration: half, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View testID={testID} style={[style, { opacity }]} accessibilityState={{ busy: true }}>{children}</Animated.View>;
}
