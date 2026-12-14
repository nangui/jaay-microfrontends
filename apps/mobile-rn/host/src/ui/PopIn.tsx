// The `pop` motion (tokens): from 0.85 and transparent to full size, on the `ease-pop` spring.
// Played once, on mount, when `play` is set and the phone allows motion; otherwise already in place.
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import { motion } from '../theme/tokens';

interface Props {
  play: boolean;
  reduced: boolean | null;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function PopIn({ play, reduced, testID, style, children }: Props) {
  const animate = play && reduced === false;
  const progress = useRef(new Animated.Value(animate ? 0 : 1)).current;

  useEffect(() => {
    if (!animate) return progress.setValue(1);
    const pop = Animated.timing(progress, { toValue: 1, duration: motion.pop.durationMs, easing: Easing.bezier(...motion.pop.easing), useNativeDriver: true });
    pop.start();
    return () => pop.stop();
    // Once, on mount: a later change of `play` does not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const opacity = progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  return <Animated.View testID={testID} style={[style, { opacity, transform: [{ scale }] }]}>{children}</Animated.View>;
}
