// « Se connecter »: an `accent` pill with a clay bead and its arrow. While it sends, « Connexion… »
// (as on the web) and the bead beats until the answer; with less motion, the bead only dims.
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { color, fontSize, motion, radius, shadow, space, size } from '../theme/tokens';
import { family } from '../ui/fonts';
import { control } from '../ui/styles';

const BEAD = size.target;
const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

interface Props {
  sending: boolean;
  reduced: boolean | null;
  onPress(): void;
}

export function SignInButton({ sending, reduced, onPress }: Props) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!sending || reduced !== false) return;
    // One beat of the `pulse` token: shrink to 0.88 and back.
    const half = motion.pulse.durationMs / motion.pulse.beats / 2;
    const to = (toValue: number) => Animated.timing(scale, { toValue, duration: half, useNativeDriver: true });
    const beat = Animated.loop(Animated.sequence([to(0.88), to(1)]));
    beat.start();
    return () => { beat.stop(); scale.setValue(1); };
  }, [sending, reduced, scale]);

  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && !sending && control.pressed]}
      accessibilityRole="button"
      accessibilityState={{ disabled: sending, busy: sending }}
      disabled={sending}
      onPress={onPress}
    >
      <Text style={styles.label}>{sending ? 'Connexion…' : 'Se connecter'}</Text>
      <Animated.View style={[styles.bead, { transform: [{ scale }] }, sending && reduced && styles.dim]} {...hidden}>
        <Svg width={BEAD} height={BEAD} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="bead" cx="30%" cy="26%" fx="30%" fy="26%" r="50%">
              <Stop offset={0} stopColor={color.onAccent} />
              <Stop offset={1} stopColor={color.rule} />
            </RadialGradient>
          </Defs>
          <Circle cx={BEAD / 2} cy={BEAD / 2} r={BEAD / 2} fill="url(#bead)" />
        </Svg>
        <View style={styles.arrow}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color.accent} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12h14M13 6l6 6-6 6" />
          </Svg>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: space.s7 + space.s1, borderRadius: radius.rPill, backgroundColor: color.accent, ...shadow.shadowGlow,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.s5, paddingRight: space.s1,
  },
  label: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tLg, color: color.onAccent },
  bead: { width: BEAD, height: BEAD, borderRadius: BEAD / 2 },
  arrow: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.7 },
});
