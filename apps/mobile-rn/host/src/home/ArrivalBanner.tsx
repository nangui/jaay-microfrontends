// « {module} est disponible. »: a capsule above the tab bar, like it, for `toast.dwellMs`. It slides
// in (`slide`) unless the phone asks for less motion; screen readers hear it once.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, Text } from 'react-native';
import type { Arrival } from '../realtime/useShopModules';
import { color, fontSize, motion, radius, shadow, space } from '../theme/tokens';
import { family } from '../ui/fonts';
import { Icon } from '../ui/Icon';

/** The mockups' `glass-dark`: ink at 86 %. */
const GLASS_DARK = 'rgba(29, 27, 22, 0.86)';
const SLIDE_DELAY_MS = 400;

export function ArrivalBanner({ arrival, reduced, bottom }: { arrival: Arrival | null; reduced: boolean | null; bottom: number }) {
  const [shown, setShown] = useState<Arrival | null>(null);
  const slide = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!arrival) return;
    setShown(arrival);
    // Android reads the live region; iOS needs the announcement.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`${arrival.module.name} est disponible.`);
    let enter: Animated.CompositeAnimation | undefined;
    if (reduced === false) {
      slide.setValue(0);
      enter = Animated.timing(slide, { toValue: 1, duration: motion.slide.durationMs, delay: SLIDE_DELAY_MS, useNativeDriver: true });
      enter.start();
    } else slide.setValue(1);
    const leave = setTimeout(() => setShown(null), motion.toast.dwellMs + (reduced === false ? motion.slide.durationMs : 0));
    return () => { clearTimeout(leave); enter?.stop(); };
    // A new arrival restarts it; the motion setting is read when it comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrival]);

  if (!shown) return null;
  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [20, 0] });
  return (
    <Animated.View style={[styles.toast, { bottom, opacity: slide, transform: [{ translateY }] }]} accessibilityLiveRegion="polite">
      <Icon name={shown.module.key} color={color.paper} />
      <Text style={styles.text}>{`${shown.module.name} est disponible.`}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute', left: space.s4, right: space.s4, flexDirection: 'row', alignItems: 'center', gap: space.s3,
    paddingVertical: space.s3, paddingHorizontal: space.s4, borderRadius: radius.rPill, backgroundColor: GLASS_DARK, ...shadow.shadow2,
  },
  text: { flexShrink: 1, fontFamily: family.body, fontWeight: '400', fontSize: fontSize.tMd, color: color.paper },
});
